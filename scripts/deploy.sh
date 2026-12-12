#!/usr/bin/env bash
# =============================================================================
# deploy.sh — build the site and put it at the root of basemap.oceanstream.io
# =============================================================================
#   scripts/deploy.sh --dry-run   # check, build, and list what would go where
#   scripts/deploy.sh             # check, build, upload, and refresh the CDN's pages
#   scripts/deploy.sh --from DIR  # upload a build made elsewhere: no Node needed
#
# --from is for a host with the bucket's keys but no Node, such as an EDITO pod:
#
#   npx postdoc build --out-dir dist                      # where the site is
#   tar czf site.tgz dist scripts/deploy.sh               # copy site.tgz across, then
#   tar xzf site.tgz && scripts/deploy.sh --from dist     # where the keys are
#
# It needs only bash, curl and the AWS CLI. --dry-run works with it too.
#
# CloudFront serves s3://oceanstream-bucket/basemap/ at the domain's root, and the
# site shares that prefix with the basemap's archives, style and viewer. So this
# script adds and replaces files and never deletes any: `aws s3 sync --delete` at
# that prefix would remove the map. Files a later build no longer makes stay in the
# bucket; Vite's hashed assets are small, and nothing links to the old ones.
#
# Nor does it overwrite a file it did not put there. site-files.txt, beside the
# site, lists what the last deploy uploaded. Any other path the build would write is
# looked up on the domain first, and the deploy stops if something answers there.
#
# Credentials: CloudFerro's S3 keys in CF_S3_ACCESS_KEY_ID and CF_S3_SECRET_ACCESS_KEY,
# as a workstation's shell profile sets them, or else in AWS_ACCESS_KEY_ID and
# AWS_SECRET_ACCESS_KEY, as an EDITO pod has them. They are handed to the S3 calls
# alone. The CDN refresh is AWS proper and uses ~/.aws; without those credentials it
# is skipped, and the pages refresh on their own within five minutes.
# =============================================================================
set -euo pipefail

SITE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUCKET="${BASEMAP_S3_BUCKET:-oceanstream-bucket}"
ENDPOINT="${BASEMAP_S3_ENDPOINT:-https://s3.waw3-1.cloudferro.com}"
PREFIX="${BASEMAP_SITE_PREFIX:-basemap}"
DIST="${BASEMAP_CF_DISTRIBUTION:-EGR1EYA8P1ZFM}"
DOMAIN="${BASEMAP_SITE_URL:-https://basemap.oceanstream.io}"
MANIFEST="site-files.txt"

DRY_RUN=0
FROM=""
while (( $# )); do
    case "$1" in
        --dry-run) DRY_RUN=1 ;;
        --from) FROM="${2:?--from needs a folder}"; shift ;;
        *) printf 'unknown option: %s\n' "$1" >&2; exit 2 ;;
    esac
    shift
done

info() { printf '\033[1;34m▶ %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m  ✓ %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m  ! %s\033[0m\n' "$*" >&2; }
fail() { printf '\033[1;31m  ✗ %s\033[0m\n' "$*" >&2; exit 1; }

if [[ -n "${CF_S3_ACCESS_KEY_ID:-}" ]]; then
    S3_KEY="$CF_S3_ACCESS_KEY_ID";      S3_SECRET="${CF_S3_SECRET_ACCESS_KEY:-}"
else
    S3_KEY="${AWS_ACCESS_KEY_ID:-}";    S3_SECRET="${AWS_SECRET_ACCESS_KEY:-}"
fi
S3_REGION="${BASEMAP_S3_REGION:-waw3-1}"

# The AWS CLI against CloudFerro's endpoint, with CloudFerro's keys. The subshell
# keeps them out of every other command, the CloudFront call included.
#
# AWS_REQUEST_CHECKSUM_CALCULATION=when_required: without it the CLI streams the
# upload and the object comes back as "content-encoding: aws-chunked", which no
# browser can read (see the basemap's deploy/edito/publish-viewer.sh).
cf() (
    export AWS_ACCESS_KEY_ID="$S3_KEY" AWS_SECRET_ACCESS_KEY="$S3_SECRET" \
           AWS_DEFAULT_REGION="$S3_REGION" AWS_EC2_METADATA_DISABLED=true \
           AWS_REQUEST_CHECKSUM_CALCULATION=when_required \
           AWS_RESPONSE_CHECKSUM_VALIDATION=when_required AWS_PAGER=
    unset AWS_SESSION_TOKEN AWS_PROFILE AWS_ENDPOINT_URL
    aws --endpoint-url "$ENDPOINT" "$@"
)

if [[ -n "$S3_KEY" && -n "$S3_SECRET" ]]; then
    cf s3 ls "s3://$BUCKET/$PREFIX/" >/dev/null 2>&1 \
        || fail "CloudFerro refused the keys for s3://$BUCKET/$PREFIX/"
    ok "CloudFerro accepts the keys"
elif (( DRY_RUN )); then
    warn "no CloudFerro keys: a real run would stop here"
else
    fail "set CF_S3_ACCESS_KEY_ID and CF_S3_SECRET_ACCESS_KEY (or the AWS_ pair) first"
fi

# The file lists live in a folder of their own, so that a build given with --from is
# only ever read.
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
FILES="$WORK/files"

if [[ -n "$FROM" ]]; then
    [[ -f "$FROM/index.html" ]] || fail "$FROM has no index.html: is it a build of the site?"
    BUILD="$(cd "$FROM" && pwd)"
    info "Using the build in $BUILD"
else
    BUILD="$WORK/site"
    cd "$SITE"
    info "Checking the site"
    npx postdoc check
    info "Building into $BUILD"
    npx postdoc build --out-dir "$BUILD" >/dev/null
fi
( cd "$BUILD" && find . -type f | sed 's|^\./||' | grep -vxF "$MANIFEST" | LC_ALL=C sort ) > "$FILES"
ok "$(wc -l < "$FILES" | tr -d ' ') files"

# ---------------------------------------------------------------------------
# Never overwrite what the site did not put there
# ---------------------------------------------------------------------------
info "Checking the paths against $DOMAIN"
previous="$(curl -sf "$DOMAIN/$MANIFEST" || true)"
taken=0
while read -r file; do
    grep -qxF "$file" <<< "$previous" && continue
    code="$(curl -s -o /dev/null -w '%{http_code}' -I "$DOMAIN/$file")"
    if [[ "$code" != "404" ]]; then
        warn "$file is already there ($code) and was not put there by this script"
        taken=1
    fi
done < "$FILES"
(( taken )) && fail "stopping: rename those files in the site, or remove them from the bucket by hand"
ok "nothing the site does not own would be replaced"

# ---------------------------------------------------------------------------
# Upload, a content type and a cache lifetime at a time
# ---------------------------------------------------------------------------
# The endpoint sends whatever type it was given, and browsers refuse a module
# script that is not JavaScript, so every type is set here rather than guessed.
# Vite names what it puts in assets/ after a digest of its bytes, so those files
# can be kept for a year; everything else is kept five minutes.
TYPES=(
    "html:text/html; charset=utf-8"
    "css:text/css; charset=utf-8"
    "js:text/javascript; charset=utf-8"
    "mjs:text/javascript; charset=utf-8"
    "json:application/json"
    "svg:image/svg+xml"
    "webp:image/webp"
    "png:image/png"
    "jpg:image/jpeg"
    "ico:image/x-icon"
    "woff2:font/woff2"
    "txt:text/plain; charset=utf-8"
    "md:text/markdown; charset=utf-8"
    "xml:application/xml"
)
LONG="public, max-age=31536000, immutable"
SHORT="public, max-age=300"

s3() { cf s3 "$@" --only-show-errors; }

# One extension in one cache class: the files under assets/, or all the others.
put_group() {  # extension, content type, "assets" or "rest"
    local ext="$1" type="$2" where="$3" cache filter
    if [[ "$where" == assets ]]; then
        cache="$LONG";  filter=(--exclude '*' --include "assets/*.$ext")
    else
        cache="$SHORT"; filter=(--exclude '*' --include "*.$ext" --exclude "assets/*")
    fi
    local count
    if [[ "$where" == assets ]]; then
        count="$(grep -c "^assets/.*\.$ext\$" "$FILES" || true)"
    else
        count="$(grep -v '^assets/' "$FILES" | grep -c "\.$ext\$" || true)"
    fi
    (( count )) || return 0
    if (( DRY_RUN )); then
        ok "would put $count .$ext ($where): $type; $cache"
        return
    fi
    s3 cp "$BUILD" "s3://$BUCKET/$PREFIX/" --recursive "${filter[@]}" \
        --content-type "$type" --cache-control "$cache"
    ok "$count .$ext ($where)"
}

info "Uploading to s3://$BUCKET/$PREFIX/"
known="$(printf '%s\n' "${TYPES[@]}" | cut -d: -f1)"
for entry in "${TYPES[@]}"; do
    put_group "${entry%%:*}" "${entry#*:}" assets
    put_group "${entry%%:*}" "${entry#*:}" rest
done

# Pagefind's index files, and anything else without a type above.
others="$(grep -vE "\.($(paste -sd'|' - <<< "$known"))\$" "$FILES" || true)"
if [[ -n "$others" ]]; then
    if (( DRY_RUN )); then
        ok "would put $(wc -l <<< "$others" | tr -d ' ') other files: application/octet-stream; $SHORT"
    else
        while read -r file; do
            s3 cp "$BUILD/$file" "s3://$BUCKET/$PREFIX/$file" \
                --content-type application/octet-stream --cache-control "$SHORT"
        done <<< "$others"
        ok "$(wc -l <<< "$others" | tr -d ' ') other files"
    fi
fi

# What this deploy owns from now on: the last list and this one, since nothing is
# ever deleted.
LC_ALL=C sort -u <(printf '%s\n' "$previous" | sed '/^$/d') "$FILES" > "$WORK/$MANIFEST"
if (( DRY_RUN )); then
    ok "would put $MANIFEST ($(wc -l < "$WORK/$MANIFEST" | tr -d ' ') paths)"
else
    s3 cp "$WORK/$MANIFEST" "s3://$BUCKET/$PREFIX/$MANIFEST" \
        --content-type "text/plain; charset=utf-8" --cache-control "no-cache"
    ok "$MANIFEST"
fi

# ---------------------------------------------------------------------------
# Refresh the CDN's copies of the pages
# ---------------------------------------------------------------------------
# Everything outside assets/ keeps its name from one deploy to the next, so the
# edge holds the old copy for up to five minutes unless told. One path per
# top-level name, plus the root; CloudFront gives 1,000 paths a month free.
paths=("/" "/$MANIFEST")
while read -r top; do
    [[ "$top" == assets ]] && continue
    if [[ -d "$BUILD/$top" ]]; then paths+=("/$top/*"); else paths+=("/$top"); fi
done < <(ls -A "$BUILD" | grep -vxF "$MANIFEST")

if (( DRY_RUN )); then
    ok "would invalidate ${#paths[@]} paths on $DIST: ${paths[*]}"
else
    # CloudFront is AWS proper: drop any CloudFerro settings the shell exports, as
    # an EDITO pod does (the basemap's deploy/cdn/invalidate.sh does the same).
    AWS=(env -u AWS_ACCESS_KEY_ID -u AWS_SECRET_ACCESS_KEY -u AWS_SESSION_TOKEN \
             -u AWS_ENDPOINT_URL -u AWS_DEFAULT_REGION -u AWS_REGION AWS_PAGER= aws)
    if "${AWS[@]}" sts get-caller-identity >/dev/null 2>&1; then
        id="$("${AWS[@]}" cloudfront create-invalidation --distribution-id "$DIST" \
                --paths "${paths[@]}" --query 'Invalidation.Id' --output text)"
        ok "invalidation $id (${#paths[@]} paths)"
    else
        warn "no AWS credentials for CloudFront; the pages refresh within five minutes"
    fi
fi

echo
echo "  $DOMAIN/index.html"
