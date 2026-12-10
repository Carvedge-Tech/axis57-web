#!/usr/bin/env bash
# Push to the public organisation repository as the Carvedge GitHub App
# ("carvedge-deploy[bot]"), so no personal account shows up as the pusher;
# then push the same refs to the private backup remote "humarobot" (SSH).
#
#   scripts/push-org.sh [refs...]     # default: master slots-10
#   scripts/push-org.sh --token       # print an installation token (1 h) for the REST API
#
# Needs the App's private key in ~/.config/axis57/carvedge-deploy.pem (mode 600).
# The token is passed to git through GIT_CONFIG_* environment variables: it is
# not written to disk, the git config or the command line.
set -euo pipefail

APP_ID=${CARVEDGE_APP_ID:-6148971}
KEY=${CARVEDGE_APP_KEY:-$HOME/.config/axis57/carvedge-deploy.pem}
OWNER=Carvedge-Tech
REPO=axis57-web
API=https://api.github.com

b64url() { openssl base64 -A | tr '+/' '-_' | tr -d '='; }

app_jwt() {
	local now hdr pl
	now=$(date +%s)
	hdr=$(printf '{"alg":"RS256","typ":"JWT"}' | b64url)
	pl=$(printf '{"iat":%d,"exp":%d,"iss":"%s"}' $((now - 60)) $((now + 540)) "$APP_ID" | b64url)
	printf '%s.%s.%s' "$hdr" "$pl" "$(printf '%s.%s' "$hdr" "$pl" | openssl dgst -sha256 -sign "$KEY" -binary | b64url)"
}

json() { python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('$1') or '')"; }

install_token() {
	local jwt inst tok
	[[ -r "$KEY" ]] || { echo "no App key at $KEY" >&2; exit 1; }
	jwt=$(app_jwt)
	inst=$(curl -fsS -H "Authorization: Bearer $jwt" -H 'Accept: application/vnd.github+json' \
		"$API/repos/$OWNER/$REPO/installation" | json id)
	[[ -n "$inst" ]] || { echo "the App is not installed on $OWNER/$REPO" >&2; exit 1; }
	tok=$(curl -fsS -X POST -H "Authorization: Bearer $jwt" -H 'Accept: application/vnd.github+json' \
		"$API/app/installations/$inst/access_tokens" -d "{\"repositories\":[\"$REPO\"]}" | json token)
	[[ -n "$tok" ]] || { echo "could not get an installation token" >&2; exit 1; }
	printf '%s' "$tok"
}

if [[ "${1:-}" == "--token" ]]; then
	install_token
	exit 0
fi

refs=("$@")
((${#refs[@]})) || refs=(master slots-10)
tok=$(install_token)
auth=$(printf 'x-access-token:%s' "$tok" | openssl base64 -A)
echo "push to $OWNER/$REPO as the App: ${refs[*]}"
GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0="http.https://github.com/.extraheader" \
	GIT_CONFIG_VALUE_0="AUTHORIZATION: basic $auth" \
	git push "https://github.com/$OWNER/$REPO.git" "${refs[@]}"
unset tok auth
if git remote get-url humarobot >/dev/null 2>&1; then
	echo "push to the private backup (humarobot): ${refs[*]}"
	git push humarobot "${refs[@]}"
fi
