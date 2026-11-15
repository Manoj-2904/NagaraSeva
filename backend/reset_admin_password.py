
import os
from getpass import getpass
from pwdlib import PasswordHash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ENV_FILE = os.path.join(BASE_DIR, ".env")

password1 = getpass("Enter your NEW admin password: ")
password2 = getpass("Confirm your NEW admin password: ")

if not password1:
    print("Password cannot be empty.")
    raise SystemExit(1)

if password1 != password2:
    print("Passwords do not match. Nothing was changed.")
    raise SystemExit(1)

hashed_password = PasswordHash.recommended().hash(password1)

with open(ENV_FILE, "r", encoding="utf-8") as file:
    lines = file.read().splitlines()

updated = False

for index, line in enumerate(lines):
    if line.startswith("ADMIN_PASSWORD="):
        lines[index] = f'ADMIN_PASSWORD="{hashed_password}"'
        updated = True
        break

if not updated:
    lines.append(f'ADMIN_PASSWORD="{hashed_password}"')

with open(ENV_FILE, "w", encoding="utf-8") as file:
    file.write("\n".join(lines) + "\n")

print("Admin password hash updated successfully!")
