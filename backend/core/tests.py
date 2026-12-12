from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

TEXT = ("Photosynthesis converts light into chemical energy inside chloroplasts. " * 8).encode()


class DocChatTests(APITestCase):
    def signup(self, name="alice"):
        self.client.post("/api/auth/register/", {"username": name, "email": f"{name}@x.com", "password": "secret12"})
        t = self.client.post("/api/auth/login/", {"username": name, "password": "secret12"}).data["access"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {t}")

    def upload(self, name="notes.txt", data=TEXT):
        with patch("core.views.call_ai", return_value={"chunks": 3}):
            return self.client.post("/api/documents/", {"file": SimpleUploadedFile(name, data)}, format="multipart")

    def test_requires_auth(self):
        self.assertEqual(self.client.get("/api/documents/").status_code, 401)

    def test_duplicate_email_rejected(self):
        self.signup("a")
        r = self.client.post("/api/auth/register/", {"username": "b", "email": "a@x.com", "password": "secret12"})
        self.assertEqual(r.status_code, 400)

    def test_upload_ok_and_bad_type(self):
        self.signup()
        r = self.upload()
        self.assertEqual((r.status_code, r.data["status"], r.data["chunks"]), (201, "ready", 3))
        self.assertEqual(self.upload("virus.exe", b"x").status_code, 400)
        self.assertEqual(self.upload("empty.txt", b"   ").status_code, 400)

    def test_ask_flow_and_isolation(self):
        self.signup("alice")
        self.upload()
        conv = self.client.post("/api/conversations/", {"document_ids": []}, format="json").data
        fake = {"answer": "Chloroplasts [1]", "sources": [{"id": 1, "title": "notes", "page": 1}], "mode": "llm"}
        with patch("core.views.call_ai", return_value=fake):
            r = self.client.post(f"/api/conversations/{conv['id']}/ask/", {"question": "Where?"}, format="json")
        self.assertEqual(r.data["assistant"]["sources"][0]["title"], "notes")
        detail = self.client.get(f"/api/conversations/{conv['id']}/").data
        self.assertEqual(len(detail["messages"]), 2)
        self.assertNotEqual(detail["title"], "New chat")
        self.signup("bob")
        self.assertEqual(self.client.get(f"/api/conversations/{conv['id']}/").status_code, 404)
        self.assertEqual(self.client.get("/api/documents/").data, [])

    def test_ask_without_documents(self):
        self.signup()
        conv = self.client.post("/api/conversations/", {}, format="json").data
        r = self.client.post(f"/api/conversations/{conv['id']}/ask/", {"question": "hi"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_explicit_document_scope_is_not_broadening(self):
        self.signup()
        first = self.upload("first.txt", TEXT).data
        second = self.upload("second.txt", b"A second document about architecture." * 8).data
        conv = self.client.post("/api/conversations/", {"document_ids": [first["id"]]}, format="json").data
        fake = {"answer": "Scoped answer", "sources": [], "mode": "extractive"}
        with patch("core.views.call_ai", return_value=fake) as mocked:
            r = self.client.post(f"/api/conversations/{conv['id']}/ask/", {"question": "What?"}, format="json")
        self.assertEqual(r.status_code, 200)
        payload = mocked.call_args.args[2]
        self.assertEqual(payload["doc_ids"], [first["id"]])
        self.assertNotIn(second["id"], payload["doc_ids"])
