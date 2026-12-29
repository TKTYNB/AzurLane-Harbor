"""Region of the public config being built. Every subprocess builds one region."""
import datetime
import os

REGION = os.getenv("HARBOR_REGION", "JP")
OFFSETS = {"CN": 8, "JP": 9, "EN": -7}
if REGION not in OFFSETS:
    raise ValueError("Unsupported Harbor region")
SERVER_TIME = datetime.timezone(datetime.timedelta(hours=OFFSETS[REGION]))
NEWS = {"CN": "https://game.bilibili.com/blhx/", "JP": "https://azurlane.jp/news/",
        "EN": "https://azurlane.yo-star.com/news/"}[REGION]
