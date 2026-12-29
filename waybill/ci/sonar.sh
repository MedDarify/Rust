#!/bin/sh
# Prepares SonarQube and prints a token for one scan. Everything can be repeated.
#   SONAR_URL, SONAR_PASSWORD  where it is, and the password the admin shall have
#   TOKEN_NAME                 the token is thrown away again with:  sonar.sh drop
set -eu
# The password goes to curl through a pipe, so it is not in the list of processes.
ask() { path=$1; shift; printf 'user = "admin:%s"\n' "$PASS" | curl -sS -K - "$@" "$SONAR_URL/api/$path"; }
PASS=$SONAR_PASSWORD
if [ "${1:-}" = drop ]; then ask user_tokens/revoke -d "name=$TOKEN_NAME"; exit 0; fi

for i in $(seq 90); do curl -s "$SONAR_URL/api/system/status" | grep -q '"status":"UP"' && break; [ "$i" = 90 ] && { echo 'SonarQube does not start. Look at: docker compose --profile ci logs sonarqube' >&2; exit 1; }; sleep 2; done
if ! ask authentication/validate | grep -q '"valid":true'; then
  # The first time: SonarQube comes with admin/admin.
  PASS=admin
  printf 'data-urlencode = "password=%s"\n' "$SONAR_PASSWORD" > "$HOME/.sonar-new" && chmod 600 "$HOME/.sonar-new"
  code=$(ask users/change_password -o /dev/null -w '%{http_code}' -d login=admin -d previousPassword=admin -K "$HOME/.sonar-new")
  rm -f "$HOME/.sonar-new"
  [ "$code" = 204 ] || { echo 'SonarQube did not take SONAR_PASSWORD from .env. It wants 12 characters with a big and a small letter, a digit and a sign.' >&2; exit 1; }
  PASS=$SONAR_PASSWORD
fi

# The gate. It looks at all of the code, not only at what is new, so a red build always means the same thing.
if ! ask qualitygates/list | grep -q '"name":"Waybill"'; then
  ask qualitygates/create -o /dev/null -d name=Waybill
  # A new gate brings conditions of its own. Ours replace them.
  for id in $(ask 'qualitygates/show?name=Waybill' | grep -o '"id":"[^"]*","metric"' | cut -d'"' -f4); do ask qualitygates/delete_condition -d "id=$id"; done
  # Ratings: 1 is A. "GT 1" fails on B and worse.
  for rule in 'reliability_rating GT 1' 'security_rating GT 1' 'sqale_rating GT 1' 'coverage LT 80' 'duplicated_lines_density GT 3'; do
    set -- $rule
    ask qualitygates/create_condition -o /dev/null -d gateName=Waybill -d "metric=$1" -d "op=$2" -d "error=$3"
  done
fi
ask 'projects/search?projects=waybill' | grep -q '"key":"waybill"' || ask projects/create -o /dev/null -d project=waybill -d name=Waybill
ask qualitygates/select -o /dev/null -d gateName=Waybill -d projectKey=waybill
ask user_tokens/generate -d "name=$TOKEN_NAME" | grep -o '"token":"[^"]*"' | cut -d'"' -f4
