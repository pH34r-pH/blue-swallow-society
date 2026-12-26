"""Keep public Azure paths visible until the protected Fleet recovery gate (#53)."""

import json
import re
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
OWNER = "pH34r-pH/long-haul-fleet"
WORKFLOWS = ROOT / ".github/workflows"
DEPLOY = "deploy-static-web-app.yml"
LEGACY = "azure-static-web-apps-wonderful-pond-0623ed81e.yml"
PREVIEW = "infra-whatif.yml"
BASEMAP = "publish-wardriver-basemap.yml"
RELEASE = "functions-release.yml"
MANUAL = {
    DEPLOY: {"deploy-infra", "deploy-app"},
    LEGACY: {"build_and_deploy_job"},
    PREVIEW: {"whatif"},
    BASEMAP: {"publish"},
}


class WorkflowLoader(yaml.BaseLoader):
    """Keep 'on' as text and reject ambiguous permission or trigger mappings."""

    def construct_mapping(self, node, deep=False):
        mapping = super().construct_mapping(node, deep)
        if len(mapping) != len(node.value) or "<<" in mapping:
            raise ValueError("Duplicate or merged workflow key")
        return mapping


def read_workflows():
    return {
        path.name: yaml.load(path.read_bytes(), Loader=WorkflowLoader)
        for path in WORKFLOWS.iterdir()
        if path.suffix.lower() in {".yml", ".yaml"}
    }


def actions(job):
    return {
        entry["uses"].partition("@")[0].lower()
        for entry in [job, *job.get("steps", [])]
        if "uses" in entry
    }


def has_identity(scope):
    permissions = scope.get("permissions", {})
    if permissions == "write-all":
        raise ValueError("Unexpected blanket write grant")
    return isinstance(permissions, dict) and permissions.get("id-token") == "write"


class DeploymentAuthorityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.workflows = read_workflows()

    def test_protected_owner_and_open_cutover(self):
        profile = json.loads((ROOT / "governance/repository-profile.json").read_bytes())
        self.assertTrue(
            profile["authority"]["deployment_authority"].startswith(
                f"{OWNER} owns protected "
            )
        )
        self.assertEqual(profile["change_control"]["production_promotion"], "protected")
        self.assertTrue(profile["boundaries"]["deployment_separate_from_acceptance"])
        cutover = [
            row
            for row in profile["stabilization"]
            if row["id"] == "fleet-owned-cutover"
        ]
        self.assertEqual(
            [(item["priority"], item["status"]) for item in cutover], [("P0", "active")]
        )

    def test_handoff_lists_every_retained_manual_path(self):
        handoff = (ROOT / "docs/public-ci-handoff.md").read_text(encoding="utf-8")
        text = " ".join(handoff.split())
        self.assertIn(
            f"[Long-Haul Fleet](https://github.com/{OWNER}) owns private hosting, DNS, deployment and recovery",
            text,
        )
        self.assertIn("Fleet owns the protected recovery decision.", text)
        for path in MANUAL:
            with self.subTest(path=path):
                self.assertEqual(handoff.splitlines().count(f"### {path}"), 1)
                self.assertNotIn("disabled", self.workflows[path]["name"].lower())

    def test_retained_azure_jobs_are_manual_only(self):
        for path, job_ids in MANUAL.items():
            workflow = self.workflows[path]
            with self.subTest(path=path):
                self.assertEqual(set(workflow["on"]), {"workflow_dispatch"})
                self.assertEqual(set(workflow["jobs"]), job_ids)
        for job in self.workflows[DEPLOY]["jobs"].values():
            self.assertEqual(
                job["if"],
                "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'",
            )
        self.assertEqual(
            self.workflows[BASEMAP]["jobs"]["publish"]["environment"],
            "wardriver-basemap-publication",
        )

    def test_direct_azure_cli_and_existing_group_preview(self):
        # Only literal CLI operations in workflow steps. No shell execution.
        calls = {}
        for path, workflow in self.workflows.items():
            for job_id, job in workflow["jobs"].items():
                for step in job.get("steps", []):
                    for verb in re.findall(
                        r"\baz\s+([a-z][a-z-]*(?:[ \t]+[a-z][a-z-]*)*)\b",
                        step.get("run", ""),
                    ):
                        calls.setdefault((path, job_id), set()).add(verb)
        self.assertEqual(
            set(calls),
            {
                (PREVIEW, "whatif"),
                (DEPLOY, "deploy-infra"),
                (DEPLOY, "deploy-app"),
                (BASEMAP, "publish"),
            },
        )
        self.assertEqual(
            calls[PREVIEW, "whatif"], {"group show", "deployment group what-if"}
        )

    def test_azure_actions_and_oidc_stay_in_the_reviewed_jobs(self):
        identities, azure = set(), set()
        for path, workflow in self.workflows.items():
            if has_identity(workflow):
                identities.add((path, "*"))
            for job_id, job in workflow["jobs"].items():
                if has_identity(job):
                    identities.add((path, job_id))
                for action in actions(job):
                    if action.startswith("azure/"):
                        azure.add((path, job_id, action))
        self.assertEqual(
            identities,
            {
                (PREVIEW, "*"),
                (BASEMAP, "*"),
                (DEPLOY, "deploy-infra"),
                (DEPLOY, "deploy-app"),
                (RELEASE, "release"),
            },
        )
        self.assertEqual(
            azure,
            {
                (PREVIEW, "whatif", "azure/login"),
                (BASEMAP, "publish", "azure/login"),
                (DEPLOY, "deploy-infra", "azure/login"),
                (DEPLOY, "deploy-app", "azure/login"),
                (DEPLOY, "deploy-app", "azure/static-web-apps-deploy"),
                (LEGACY, "build_and_deploy_job", "azure/static-web-apps-deploy"),
            },
        )

    def test_release_identity_is_for_tagged_artifacts(self):
        workflow = self.workflows[RELEASE]
        self.assertEqual(workflow["on"]["push"], {"tags": ["v*"]})
        job = workflow["jobs"]["release"]
        self.assertEqual(job["if"], "startsWith(github.ref, 'refs/tags/v')")
        self.assertEqual(job["needs"], "validate")
        self.assertIn("actions/attest", actions(job))


if __name__ == "__main__":
    unittest.main()
