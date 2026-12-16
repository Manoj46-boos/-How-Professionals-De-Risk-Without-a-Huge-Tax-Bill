#!/usr/bin/env bash
# upload-hf.sh — upload the rendered film to Hugging Face WITHOUT ever
# writing the token into code or logs.
#
# Token sources, in order:
#   1. HF_TOKEN already in the environment (Kaggle Secrets surface as env
#      vars when you add them in Notebook "Secrets" / or pull them
#      explicitly — see the notebook cell below).
#   2. Kaggle Secrets via kaggle_secrets (notebook only).
#
# Notebook cell to run BEFORE this script on Kaggle (prints nothing):
#   from kaggle_secrets import UserSecretsClient
#   import os
#   os.environ["HF_TOKEN"] = UserSecretsClient().get_secret("HF_TOKEN")
#
# Usage:
#   bash scripts/upload-hf.sh <hf-repo-id> <file.mp4> [remote-filename]
#     e.g. bash scripts/upload-hf.sh myname/derisk-explainer film-cut-final.mp4 film.mp4
set -euo pipefail

REPO_ID="${1:?usage: upload-hf.sh <hf-repo-id> <file.mp4> [remote-name]}"
FILE="${2:?usage: upload-hf.sh <hf-repo-id> <file.mp4> [remote-name]}"
REMOTE="${3:-$(basename "$FILE")}"

# never print the token; only verify presence
if [ -z "${HF_TOKEN:-}" ]; then
  if python3 -c "import kaggle_secrets" 2>/dev/null; then
    HF_TOKEN=$(python3 - <<'PY'
from kaggle_secrets import UserSecretsClient
import os
tok = UserSecretsClient().get_secret("HF_TOKEN")
assert tok and tok.strip()
print(tok)
PY
)
    export HF_TOKEN
  else
    echo "ERROR: HF_TOKEN is not set." >&2
    echo "On Kaggle: add a Secret named HF_TOKEN, then in the notebook run:" >&2
    echo "  from kaggle_secrets import UserSecretsClient" >&2
    echo "  import os; os.environ['HF_TOKEN'] = UserSecretsClient().get_secret('HF_TOKEN')" >&2
    echo "Then re-run this script. The token is never written to disk or logs." >&2
    exit 2
  fi
fi

pip install -q "huggingface_hub[cli]" >/dev/null 2>&1 || true
# `hf upload` reads the token from the environment (HF_TOKEN); nothing is echoed
hf upload "$REPO_ID" "$FILE" "$REMOTE" --repo-type model
echo "uploaded $REMOTE -> https://huggingface.co/$REPO_ID (token source: environment)"
