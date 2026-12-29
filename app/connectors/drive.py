import os
import re

BASE = "https://www.googleapis.com/drive/v3/files"
DOC = "application/vnd.google-apps.document"
FOLDER = "application/vnd.google-apps.folder"
PDF = "application/pdf"
TEXT = "text/plain"
LIMIT = 20 * 1024 * 1024


class InvalidDocument(ValueError):
    pass


class Drive:
    def __init__(self):
        from google.auth.transport.requests import AuthorizedSession
        from google.oauth2.service_account import Credentials

        self.root = os.environ["DRIVE_FOLDER_ID"]
        if not re.fullmatch(r"[\w-]+", self.root):
            raise ValueError("Invalid folder ID")
        credentials = Credentials.from_service_account_file(
            os.environ["GOOGLE_APPLICATION_CREDENTIALS"],
            scopes=["https://www.googleapis.com/auth/drive.readonly"])
        self.identity = self.root + ":" + credentials.service_account_email
        self.session = AuthorizedSession(credentials)

    def files(self):
        queue = [(self.root, "")]
        while queue:
            folder, path = queue.pop()
            params = dict(q=f"'{folder}' in parents and trashed = false",
                          fields="nextPageToken,incompleteSearch,files(id,name,mimeType,version,size)",
                          pageSize=1000, supportsAllDrives=True, includeItemsFromAllDrives=True)
            while True:
                response = self.session.get(BASE, params=params, timeout=30)
                response.raise_for_status()
                page = response.json()
                if page.get("incompleteSearch"):
                    raise RuntimeError("Incomplete Drive listing")
                for item in page["files"]:
                    if item["mimeType"] == FOLDER:
                        if item["name"].strip().casefold() not in {"restricted", "archive"}:
                            queue.append((item["id"], path + item["name"] + "/"))
                    else:
                        yield dict(item, folder=path.rstrip("/"))
                if not page.get("nextPageToken"):
                    break
                params["pageToken"] = page["nextPageToken"]

    def read(self, item):
        url = BASE + "/" + item["id"]
        params = {"alt": "media", "supportsAllDrives": True}
        if item["mimeType"] == DOC:
            url += "/export"
            params = {"mimeType": TEXT}
        with self.session.get(url, params=params, stream=True, timeout=60) as response:
            if response.status_code in (403, 404) and not any(
                    e.get("reason") in ("rateLimitExceeded", "userRateLimitExceeded")
                    for e in response.json().get("error", {}).get("errors", [])):
                raise InvalidDocument("inaccessible")
            response.raise_for_status()
            data = bytearray()
            for block in response.iter_content(65536):
                data.extend(block)
                if len(data) > LIMIT:
                    raise InvalidDocument("too large")
            return bytes(data)
