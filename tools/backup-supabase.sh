#!/usr/bin/env bash
set -euo pipefail
umask 077

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 PRIVATE_OUTPUT_DIRECTORY" >&2
  exit 2
fi
: "${HOPE_BACKUP_CERT:?Set the path to the verified public backup certificate}"
: "${HOPE_STORAGE_ENDPOINT:?Set the Supabase S3 endpoint}"
: "${HOPE_BACKUP_BUCKETS:?Set the space-separated list of all project Storage buckets}"
: "${PGSERVICE:?Set a libpq service name with a verified TLS connection}"

for command in pg_dump pg_restore aws openssl tar sha256sum; do
  command -v "$command" >/dev/null || { echo "$command is required" >&2; exit 2; }
done

openssl x509 -in "$HOPE_BACKUP_CERT" -noout -checkend 0 >/dev/null

output_dir="$(cd -- "$1" && pwd -P)"
bundle_id="hope-supabase-$(date -u +%Y%m%dT%H%M%SZ)"
# Keep cleartext in a private temporary directory on the runner's encrypted disk.
stage_dir="$(mktemp -d "${TMPDIR:-/tmp}/hope-backup.XXXXXXXX")"
result_dir="$(mktemp -d "$output_dir/.hope-backup.XXXXXXXX")"
trap 'rm -rf -- "$stage_dir" "$result_dir"' EXIT

export PGSSLMODE=verify-full
pg_dump --format=custom --schema=public --file="$stage_dir/public.dump"
pg_dump --format=custom --data-only --table=auth.users --table=auth.identities --file="$stage_dir/auth-accounts.dump"
pg_restore --list "$stage_dir/public.dump" >/dev/null
pg_restore --list "$stage_dir/auth-accounts.dump" >/dev/null

read -r -a buckets <<< "$HOPE_BACKUP_BUCKETS"
for bucket in "${buckets[@]}"; do
  if [[ ! "$bucket" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]+$ ]]; then
    echo 'Unsupported bucket name in backup configuration.' >&2
    exit 2
  fi
  mkdir -p -- "$stage_dir/storage/$bucket"
  aws --endpoint-url "$HOPE_STORAGE_ENDPOINT" s3 sync "s3://$bucket/" "$stage_dir/storage/$bucket/" --no-progress --only-show-errors
done

mkdir -p "$result_dir/$bundle_id"
(
  cd -- "$stage_dir"
  find public.dump auth-accounts.dump storage -type f -print0 | sort -z | xargs -0 -r sha256sum > manifest.sha256
  tar -cf - public.dump auth-accounts.dump storage manifest.sha256
) | openssl cms -encrypt -binary -aes-256-gcm -stream -outform DER -recip "$HOPE_BACKUP_CERT" -out "$result_dir/$bundle_id/backup.tar.cms"

(
  cd -- "$result_dir/$bundle_id"
  sha256sum backup.tar.cms > backup.tar.cms.sha256
  sha256sum -c backup.tar.cms.sha256 >/dev/null
)
if [[ -e "$output_dir/$bundle_id" ]]; then
  echo 'A backup with this timestamp already exists.' >&2
  exit 1
fi
mv -T -- "$result_dir/$bundle_id" "$output_dir/$bundle_id"
echo "Encrypted backup created at $output_dir/$bundle_id"
