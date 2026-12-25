#!/usr/bin/env python3
"""Give the sign-in pages (Cognito managed login) the Flexmywork look: cream page, ink button,
orange accents, rounded form, our logo, and the same look for the email with the sign-in code. Run by hand after infra/create-signin.sh:
    python3 infra/style-signin.py
It reads the current style of each client, changes the colours and shapes, and writes it back."""
import base64, json, os, subprocess, sys

POOL = "ap-south-1_UdlcFcDxy"
CLIENTS = ["7anptoo7senphlgv70ihs3a2a8", "4qllilp2co4vql63natav7vftp"]  # app, admin
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOGO = os.path.join(ROOT, "infra/signin-logo.png")  # the lockup with its empty margins cut, so it shows large on the form
BACK = os.path.join(ROOT, "infra/signin-background.svg")  # dots, three circles and a sheet of paper
ENV = dict(os.environ, AWS_PROFILE=os.environ.get("AWS_PROFILE", "flexmywork"), AWS_REGION="ap-south-1", AWS_PAGER="")
INK, CREAM, CARD, LINE, HOT, HOT_DARK, MUTED = "14161aff", "f6f4eeff", "fffdf8ff", "e4dfd2ff", "ff5a1fff", "d9450fff", "5d6068ff"

def aws(*args):
    out = subprocess.run(["aws", "cognito-idp", *args, "--output", "json"], env=ENV, capture_output=True, text=True)
    if out.returncode: sys.exit(out.stderr)
    return json.loads(out.stdout or "{}")

def style(s):
    c, k = s["components"], s["componentClasses"]
    c["pageBackground"]["lightMode"]["color"] = CREAM
    c["pageBackground"]["image"]["enabled"] = True
    c["form"]["lightMode"].update(backgroundColor=CARD, borderColor=LINE)
    c["form"]["borderRadius"] = 24.0
    c["form"]["logo"].update(enabled=True, location="CENTER", position="TOP", formInclusion="IN")
    c["pageText"]["lightMode"].update(bodyColor=MUTED, headingColor=INK, descriptionColor=MUTED)
    b = c["primaryButton"]["lightMode"]
    b["defaults"].update(backgroundColor=INK, textColor="ffffffff")
    b["hover"].update(backgroundColor=HOT, textColor=INK)
    b["active"].update(backgroundColor=HOT_DARK, textColor="ffffffff")
    b = c["secondaryButton"]["lightMode"]
    b["defaults"].update(backgroundColor=CARD, borderColor=INK, textColor=INK)
    b["hover"].update(backgroundColor=CREAM, borderColor=INK, textColor=INK)
    b["active"].update(backgroundColor=LINE, borderColor=INK, textColor=INK)
    k["buttons"]["borderRadius"] = 24.0
    k["input"]["borderRadius"] = 12.0
    k["input"]["lightMode"]["defaults"].update(backgroundColor="ffffffff", borderColor=LINE)
    k["inputLabel"]["lightMode"]["textColor"] = INK
    k["focusState"]["lightMode"]["borderColor"] = HOT
    k["link"]["lightMode"]["defaults"]["textColor"] = HOT_DARK
    k["link"]["lightMode"]["hover"]["textColor"] = INK
    k["optionControls"]["lightMode"]["selected"].update(backgroundColor=INK, foregroundColor="ffffffff")
    s["categories"]["global"]["colorSchemeMode"] = "LIGHT"
    return s

logo = base64.b64encode(open(LOGO, "rb").read()).decode()
back = base64.b64encode(open(BACK, "rb").read()).decode()
b64 = lambda path: base64.b64encode(open(os.path.join(ROOT, path), "rb").read()).decode()
flexa = b64("infra/signin-flexa.svg")  # written by scripts/email-art.mjs
assets = [{"Category": "FORM_LOGO", "ColorMode": "LIGHT", "Extension": "PNG", "Bytes": logo},
          {"Category": "PAGE_BACKGROUND", "ColorMode": "LIGHT", "Extension": "SVG", "Bytes": back},
          # the pictures on the "enter your password" and "enter the code" screens: Flexa, not the stock ones
          {"Category": "EMAIL_GRAPHIC", "ColorMode": "LIGHT", "Extension": "SVG", "Bytes": flexa},
          {"Category": "PASSWORD_GRAPHIC", "ColorMode": "LIGHT", "Extension": "SVG", "Bytes": flexa},
          # the icon in the browser tab
          {"Category": "FAVICON_ICO", "ColorMode": "LIGHT", "Extension": "ICO", "Bytes": b64("apps/web/public/favicon.ico")},
          {"Category": "FAVICON_SVG", "ColorMode": "LIGHT", "Extension": "SVG", "Bytes": b64("apps/web/public/favicon.svg")}]
for client in CLIENTS:
    now = aws("describe-managed-login-branding-by-client", "--user-pool-id", POOL, "--client-id", client, "--return-merged-resources")["ManagedLoginBranding"]
    aws("update-managed-login-branding", "--user-pool-id", POOL, "--managed-login-branding-id", now["ManagedLoginBrandingId"],
        "--no-use-cognito-provided-values", "--settings", json.dumps(style(now["Settings"])), "--assets", json.dumps(assets))
    print("styled", client)

# the email that carries the sign-in code, in the same look, with Flexa
mail = open(os.path.join(ROOT, "infra/signin-code-email.html")).read()
aws("set-user-pool-mfa-config", "--user-pool-id", POOL, "--mfa-configuration", "ON", "--email-mfa-configuration",
    json.dumps({"Message": mail, "Subject": "Your Flexmywork sign-in code"}))
print("styled the code email")
