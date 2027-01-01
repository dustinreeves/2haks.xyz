"""Send one-time playtest codes by SMTP.

Config comes from the environment (see RUNBOOK.md): SMTP_HOST, SMTP_PORT,
SMTP_USER, SMTP_PASSWORD and optional SMTP_FROM. Real values live in .env,
which is not in Git.
"""

from __future__ import annotations

import logging
import os
import smtplib
import ssl
from email.message import EmailMessage

log = logging.getLogger("wip.mail")


class MailError(RuntimeError):
    """Could not send an email. The message is for the server log, not the visitor."""


def configured() -> bool:
    return bool(
        os.environ.get("SMTP_HOST")
        and os.environ.get("SMTP_USER")
        and os.environ.get("SMTP_PASSWORD")
    )


def send_code(to_email: str, code: str, minutes: int) -> None:
    if not configured():
        raise MailError("SMTP_HOST, SMTP_USER and SMTP_PASSWORD must be set")
    host = os.environ["SMTP_HOST"]
    port = int(os.environ.get("SMTP_PORT", "587"))
    user = os.environ["SMTP_USER"]
    password = os.environ["SMTP_PASSWORD"]
    sender = os.environ.get("SMTP_FROM") or user

    msg = EmailMessage()
    msg["Subject"] = f"Your 2haks works-in-progress code is {code}"
    msg["From"] = sender
    msg["To"] = to_email
    msg.set_content(
        "Hi!\n\n"
        f"Your one-time code to play 2haks' work in progress is: {code}\n\n"
        "Type it into the box at the bottom of https://2haks.xyz/\n"
        f"The code expires in {minutes} minutes and works once.\n\n"
        "- Dustin & Tripp\n"
    )

    try:
        context = ssl.create_default_context()
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=15, context=context) as smtp:
                smtp.login(user, password)
                smtp.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=15) as smtp:
                smtp.ehlo()
                smtp.starttls(context=context)
                smtp.ehlo()
                smtp.login(user, password)
                smtp.send_message(msg)
    except Exception as exc:  # noqa: BLE001 - every SMTP failure is reported the same way
        log.warning("could not send code email: %s", exc)
        raise MailError(f"{type(exc).__name__}: {exc}") from exc
