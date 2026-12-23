#!/usr/bin/env bash
# Read-only verification checklist for https://www.tiaramiz.my.id/
# Usage: bash verify-access.sh [BASE_URL] [ADMIN_PATH]
set -euo pipefail

BASE_URL="${1:-https://www.tiaramiz.my.id}"
ADMIN_PATH="${2:-/admin}"

check_code() {
  local label="$1"
  local url="$2"
  shift 2
  local code
  code="$(curl -s -o /dev/null -w "%{http_code}" "$@" "$url")"
  printf "%-42s -> HTTP %s  (%s)\n" "$label" "$code" "$url"
}

echo "=== Verifikasi Akses: $BASE_URL ==="
check_code "1. HTTP -> HTTPS redirect"         "http://tiaramiz.my.id/" -I
check_code "2. Root polos (human UA)"          "$BASE_URL/" -A "Mozilla/5.0"
check_code "3. Root polos (WhatsApp OG bot)"   "$BASE_URL/" -A "WhatsApp/2.23"
check_code "4. Link tamu prioritas (?k=)"      "$BASE_URL/?k=DEMO123"
check_code "5. Link tamu umum (?to=)"          "$BASE_URL/?to=Budi"
check_code "6. Alias /umum"                    "$BASE_URL/umum"
check_code "7. Alias /prioritas"               "$BASE_URL/prioritas"
check_code "8. Aset CSS publik"                "$BASE_URL/style.css"
check_code "9. Aset OG image"                  "$BASE_URL/assets/og-cover.jpg"
check_code "10. Admin tanpa Basic Auth (401)"  "$BASE_URL$ADMIN_PATH"
check_code "11. File .htaccess diblokir"       "$BASE_URL/.htaccess"
check_code "12. Folder apps-script-mfa"        "$BASE_URL/apps-script-mfa/MFA.gs"
check_code "13. File README.md diblokir"       "$BASE_URL/README.md"
check_code "14. File server.js diblokir"       "$BASE_URL/server.js"
check_code "15. File deploy template diblokir" "$BASE_URL/deploy/cpanel/htaccess.admin.example"
