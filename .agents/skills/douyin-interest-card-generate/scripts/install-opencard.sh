#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILL_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
TEMPLATE_DIR="${SKILL_DIR}/templates/fragments/opencard"
MAIN_TEMPLATE_NAME=""

usage() {
  cat <<'EOF'
Usage:
  ./scripts/install-opencard.sh <microapp_root> [--service-domain open|closed|none] [--frontend-only] [--deploy-mode none|vefaas|centralized|hybrid] [--main-template microapp-lynx|taro] [--default-card-type post] [--immersive] [--force] [--reuse]

Description:
  Install the opencard template into an initialized microapp project.
  Also injects the server CardDataModule (dy_card/data) for v1 VeFaaS projects.
  The opencard directory is installed as an independent pnpm project.
  --frontend-only uses local card data with the selected open or closed domain.
  Without --frontend-only, --service-domain closed injects CardDataModule into closed-domain-server/
  and declares the card routes as closed-domain routes.
  --service-domain none installs a local card data source and preserves the
  existing open/closed cardData.serviceDomain; it only declares server_deploy_mode=none.
  --deploy-mode defaults to INTEREST_CARD_DEPLOY_MODE when set.
  On centralized or hybrid platforms, server-backed cards initialize v2
  routing, a centralized managed-func CardData scaffold and no VeFaaS server
  business modules; extend managed-func/functions/card-data.js and manifest.json.
  Default CardDataModule endpoints remain registered in available services.
  --immersive installs a new immersive post (cardType=post).
  --reuse preserves existing opencard UI, switches standard data sources,
  and fills missing default modules and routing configuration.
  Existing business-domain switches are local Agent migrations, not installs.
  Customized data sources are preserved; Agent merges changes before verification.
  Synchronize startup scripts and installed CLI dependencies separately.
  This script only supports the latest microapp template that already exposes
  the root dev/build/lint scripts.
EOF
}

if [[ $# -lt 1 ]]; then
  usage
  exit 1
fi

DEST_INPUT="$1"
shift

FORCE=false
REUSE_OPENCARD=false
SERVICE_DOMAIN=open
FRONTEND_ONLY=false
DEPLOY_MODE="${INTEREST_CARD_DEPLOY_MODE:-}"
DEFAULT_CARD_TYPE=""
IMMERSIVE=false
while [[ $# -gt 0 ]]; do
  case "$1" in
    --frontend-only)
      FRONTEND_ONLY=true
      shift
      ;;
    --service-domain)
      SERVICE_DOMAIN="${2:-}"
      if [[ "$SERVICE_DOMAIN" != "open" && "$SERVICE_DOMAIN" != "closed" && "$SERVICE_DOMAIN" != "none" ]]; then
        echo "ERROR: --service-domain must be open or closed (legacy none is also accepted)" >&2
        usage
        exit 1
      fi
      shift 2
      ;;
    --deploy-mode)
      DEPLOY_MODE="${2:-}"
      if [[ ! "$DEPLOY_MODE" =~ ^(none|vefaas|centralized|hybrid)$ ]]; then
        echo "ERROR: --deploy-mode must be one of none, vefaas, centralized, hybrid" >&2
        usage
        exit 1
      fi
      shift 2
      ;;
    --main-template)
      MAIN_TEMPLATE_NAME="${2:-}"
      if [[ "$MAIN_TEMPLATE_NAME" != "microapp-lynx" && "$MAIN_TEMPLATE_NAME" != "taro" ]]; then
        echo "ERROR: --main-template must be microapp-lynx or taro" >&2
        exit 3
      fi
      shift 2
      ;;
    --default-card-type)
      DEFAULT_CARD_TYPE="${2:-}"
      if [[ "$DEFAULT_CARD_TYPE" != "post" ]]; then
        echo "ERROR: --default-card-type only supports post" >&2
        usage
        exit 1
      fi
      shift 2
      ;;
    --immersive)
      IMMERSIVE=true
      DEFAULT_CARD_TYPE=post
      shift
      ;;
    --force)
      FORCE=true
      shift
      ;;
    --reuse)
      REUSE_OPENCARD=true
      shift
      ;;
    *)
      echo "ERROR: unknown argument: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if [[ -n "$DEPLOY_MODE" && ! "$DEPLOY_MODE" =~ ^(none|vefaas|centralized|hybrid)$ ]]; then
  echo "ERROR: INTEREST_CARD_DEPLOY_MODE must be one of none, vefaas, centralized, hybrid (got: ${DEPLOY_MODE})" >&2
  exit 1
fi
EFFECTIVE_DEPLOY_MODE="${DEPLOY_MODE:-vefaas}"
USE_CENTRAL=false
if [[ "$SERVICE_DOMAIN" != "none" && "$FRONTEND_ONLY" != "true" && ( "$EFFECTIVE_DEPLOY_MODE" == "centralized" || "$EFFECTIVE_DEPLOY_MODE" == "hybrid" ) ]]; then
  USE_CENTRAL=true
fi
if [[ "$DEPLOY_MODE" == "none" && "$SERVICE_DOMAIN" != "none" && "$FRONTEND_ONLY" != "true" ]]; then
  echo "ERROR: platform none only allows frontend-only cards; use --frontend-only after confirming no business server is needed" >&2
  exit 1
fi

source "$SCRIPT_DIR/resolve-main-template.sh"
MAIN_TEMPLATE_DIR="$(resolve_main_template "$SKILL_DIR" "$MAIN_TEMPLATE_NAME")"

# Legacy none preserves an existing domain. An explicit domain also works without a backend.
if [[ "$SERVICE_DOMAIN" == "none" ]]; then
  FRONTEND_ONLY=true
fi

DEST_ABS="$(python3 -c 'import os,sys; print(os.path.abspath(sys.argv[1]))' "$DEST_INPUT")"
WORKSPACE_FILE="${DEST_ABS}/pnpm-workspace.yaml"
ROOT_PACKAGE="${DEST_ABS}/package.json"
OPENCARD_DIR="${DEST_ABS}/opencard"
SERVER_CARD_DATA_DIR="${DEST_ABS}/server/src/card-data"
APP_MODULE="${DEST_ABS}/server/src/app.module.ts"
SERVER_TSCONFIG="${DEST_ABS}/server/tsconfig.json"
CARD_ROUTING_CONFIG="${DEST_ABS}/config/card-routing.json"
SERVER_CARD_DATA_SRC="${TEMPLATE_DIR}/server-src/card-data"
CLOSED_DOMAIN_SERVER_DIR="${DEST_ABS}/closed-domain-server"
OPEN_APP_MODULE="${DEST_ABS}/server/src/app.module.ts"

if [[ ! -d "$DEST_ABS" ]]; then
  echo "ERROR: project root not found: $DEST_ABS" >&2
  exit 1
fi

if [[ ! -d "$TEMPLATE_DIR" ]]; then
  echo "ERROR: opencard template directory not found: $TEMPLATE_DIR" >&2
  exit 1
fi

if [[ ! -f "$WORKSPACE_FILE" || ! -f "$ROOT_PACKAGE" ]]; then
  echo "ERROR: target is not a valid microapp root: $DEST_ABS" >&2
  exit 1
fi

if [[ "$SERVICE_DOMAIN" == "closed" && "$FRONTEND_ONLY" != "true" ]]; then
  for required_path in \
    "${CLOSED_DOMAIN_SERVER_DIR}/package.json" \
    "${CLOSED_DOMAIN_SERVER_DIR}/src/app.module.ts"; do
    if [[ ! -e "$required_path" ]]; then
      echo "ERROR: closed-domain service is required for --service-domain closed: ${required_path}" >&2
      exit 1
    fi
  done
  SERVER_CARD_DATA_DIR="${CLOSED_DOMAIN_SERVER_DIR}/src/card-data"
  APP_MODULE="${CLOSED_DOMAIN_SERVER_DIR}/src/app.module.ts"
  SERVER_TSCONFIG="${CLOSED_DOMAIN_SERVER_DIR}/tsconfig.json"
else
  SERVER_CARD_DATA_DIR="${DEST_ABS}/server/src/card-data"
  APP_MODULE="${DEST_ABS}/server/src/app.module.ts"
  SERVER_TSCONFIG="${DEST_ABS}/server/tsconfig.json"
fi

has_source_files() {
  local directory="$1"
  [[ -d "$directory" ]] && find "$directory" -type f -print -quit | grep -q .
}

for required_script in dev build lint; do
  if grep -q "\"${required_script}\"" "$ROOT_PACKAGE"; then
    continue
  fi
  cat >&2 <<EOF
ERROR: current project does not expose the required root scripts.
Reason: ${ROOT_PACKAGE} is missing "${required_script}".
This script will not backport old templates.
Keep the existing project unchanged. Follow references/common/legacy-project-compatibility.md for an in-place upgrade.
EOF
  exit 1
done

if [[ -e "$OPENCARD_DIR" && "$REUSE_OPENCARD" != "true" && "$FORCE" != "true" ]]; then
  echo "ERROR: ${OPENCARD_DIR} already exists. Use --reuse to preserve it or --force to overwrite it." >&2
  exit 1
fi


if [[ "$REUSE_OPENCARD" == "true" && "$IMMERSIVE" == "true" ]]; then
  echo "ERROR: --immersive cannot be combined with --reuse; migrate existing UI in place." >&2
  exit 1
fi

if [[ "$REUSE_OPENCARD" == "true" && ! -d "$OPENCARD_DIR" ]]; then
  echo "ERROR: --reuse requires an existing opencard/ directory: ${OPENCARD_DIR}" >&2
  exit 1
fi

ROUTING_VERSION="$(python3 - "$CARD_ROUTING_CONFIG" "$SERVICE_DOMAIN" <<'PY'
import json
from pathlib import Path
import sys

path = Path(sys.argv[1])
data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
if not isinstance(data, dict):
    raise SystemExit("ERROR: card-routing.json must contain an object")
card_data = data.get("cardData", {})
artifacts = data.get("serverArtifacts", {})
if not isinstance(card_data, dict) or not isinstance(artifacts, dict):
    raise SystemExit("ERROR: cardData and serverArtifacts must contain objects")
if card_data.get("path", "/api/dy_card/data") != "/api/dy_card/data":
    raise SystemExit("ERROR: serverArtifacts requires cardData.path=/api/dy_card/data; migrate routing in place first.")
routes = card_data.get("routes", [])
if not isinstance(routes, list) or not all(isinstance(route, str) and route.strip() for route in routes):
    raise SystemExit("ERROR: cardData.routes must contain an array of non-empty paths")
for field in ("serverFileEmpty", "closedDomainServerFileEmpty"):
    if field in artifacts and type(artifacts[field]) is not bool:
        raise SystemExit(f"ERROR: serverArtifacts.{field} must be a boolean")
domain = card_data.get("serviceDomain")
if domain is not None and domain not in ("open", "closed"):
    raise SystemExit("ERROR: cardData.serviceDomain must be open or closed; migrate legacy none using project capability evidence.")
version = data.get("version", 1)
if version == 2 and sys.argv[2] != "none" and domain != sys.argv[2]:
    raise SystemExit("ERROR: v2 service-domain changes require an in-place managed-function migration.")
if sys.argv[2] == "none" and domain not in ("open", "closed"):
    raise SystemExit("ERROR: frontend-only installation requires an explicit cardData.serviceDomain=open or closed; determine the domain from project capabilities before installing.")
print(version)
PY
)"

for service_dir in "${DEST_ABS}/server" "$CLOSED_DOMAIN_SERVER_DIR"; do
  if [[ "$service_dir" == "${DEST_ABS}/server" && ! -f "${service_dir}/package.json" ]]; then
    echo "ERROR: target service file is required: ${service_dir}/package.json" >&2
    exit 1
  fi
  [[ -f "${service_dir}/package.json" ]] || continue
  for required_path in "${service_dir}/src/app.module.ts" "${service_dir}/tsconfig.json"; do
    if [[ ! -f "$required_path" ]]; then
      echo "ERROR: target service file is required: ${required_path}" >&2
      exit 1
    fi
  done
  # A partial business module cannot safely be completed with default files.
  # Reject before installing UI or changing routing, and leave migration to Agent.
  if has_source_files "${service_dir}/src/card-data"; then
    for required_source in card-data.controller.ts card-data.module.ts card-data.service.ts card-data.types.ts; do
      if [[ ! -f "${service_dir}/src/card-data/${required_source}" ]]; then
        echo "ERROR: incomplete CardDataModule: ${service_dir}/src/card-data/${required_source}; migrate in place first." >&2
        exit 1
      fi
    done
  fi
done

if [[ "$USE_CENTRAL" == "true" && "$ROUTING_VERSION" != "2" ]]; then
  # Centralized initialization replaces VeFaaS business with managed functions.
  # Only untouched starter services may be converted automatically.
  python3 - "$DEST_ABS" "$SKILL_DIR" "$MAIN_TEMPLATE_DIR" "$CARD_ROUTING_CONFIG" <<'PY'
from pathlib import Path
import json
import re
import sys

project, skill, main_template, routing_path = map(Path, sys.argv[1:])
routing = json.loads(routing_path.read_text(encoding="utf-8")) if routing_path.exists() else {}
card_data = routing.get("cardData", {}) if isinstance(routing, dict) else {}
routes = card_data.get("routes", []) if isinstance(card_data, dict) else []
if any(route != "/api/dy_card/data" for route in routes):
    raise SystemExit("ERROR: centralized initialization cannot migrate existing card routes in place; follow managed-functions.md.")
health_module = skill / "templates/fragments/opencard/install-assets/health-only-app.module.ts"
for domain, controller in [("server", "app.controller.ts"), ("closed-domain-server", "health.controller.ts")]:
    service = project / domain
    if not service.exists():
        if domain == "closed-domain-server":
            continue
        raise SystemExit(f"ERROR: target service directory is required: {service}")
    source = service / "src"
    template = main_template / domain / "src"
    if not template.is_dir():
        print(f"ERROR: main-app template is missing the {domain}/src baseline: {template}. "
              f"This is a Skill packaging defect, not a project change.", file=sys.stderr)
        sys.exit(3)
    for required in ["app.module.ts", controller]:
        if not (template / required).is_file():
            print(f"ERROR: packaged Skill is missing the {domain}/src/{required} baseline.", file=sys.stderr)
            sys.exit(3)
        if not (source / required).is_file():
            raise SystemExit(f"ERROR: cannot initialize centralized mode with missing {domain} src/{required}; migrate in place first.")
    for file in source.rglob("*"):
        if not file.is_file():
            continue
        relative = file.relative_to(source)
        baseline = template / relative
        content = file.read_bytes()
        if relative.parts[0] == "card-data":
            baseline = skill / "templates/fragments/opencard/server-src" / relative
        if str(relative) == "app.module.ts":
            content = re.sub(rb"^import \{ CardDataModule \} from './card-data/card-data.module';\n", b"", content, flags=re.MULTILINE)
            content = re.sub(rb"^[ \t]*imports: \[CardDataModule\],\n", b"", content, flags=re.MULTILINE)
        if baseline.is_file() and content == baseline.read_bytes():
            continue
        if domain == "server" and str(relative) == "app.module.ts" and content == health_module.read_bytes():
            continue
        raise SystemExit(
            f"ERROR: cannot initialize centralized mode over existing {domain} business source: src/{relative}; "
            "preserve the project and migrate in place per references/common/managed-functions.md."
        )
    sql_dir = service / "sql"
    if sql_dir.exists():
        for file in sql_dir.rglob("*.sql"):
            relative = file.relative_to(sql_dir)
            baseline = main_template / domain / "sql" / relative
            if baseline.is_file() and file.read_bytes() == baseline.read_bytes():
                continue
            raise SystemExit(
                f"ERROR: cannot initialize centralized mode over existing {domain} SQL: sql/{relative}; "
                "centralized functions cannot use SQL or MySQL."
            )
PY
fi

if [[ "$FRONTEND_ONLY" == "true" ]]; then
  # Installation is not a business migration. Only known starter/health sources
  # can be declared empty automatically; customized projects must migrate in place.
  python3 - "$DEST_ABS" "$SKILL_DIR" "$MAIN_TEMPLATE_DIR" <<'PY'
from pathlib import Path
import re
import sys

project, skill, main_template = map(Path, sys.argv[1:])
health_module = skill / "templates/fragments/opencard/install-assets/health-only-app.module.ts"
for domain, controller in [("server", "app.controller.ts"), ("closed-domain-server", "health.controller.ts")]:
    service = project / domain
    if not service.exists() and domain == "closed-domain-server":
        continue
    source = service / "src"
    template = main_template / domain / "src"
    if not template.is_dir():
        print(f"ERROR: main-app template is missing the {domain}/src baseline: {template}. "
              f"This is a Skill packaging defect, not a project change.", file=sys.stderr)
        sys.exit(3)
    for required in ["app.module.ts", controller]:
        if not (template / required).is_file():
            print(f"ERROR: packaged Skill is missing the {domain}/src/{required} baseline.", file=sys.stderr)
            sys.exit(3)
        if not (source / required).is_file():
            raise SystemExit(f"ERROR: cannot confirm empty {domain}: missing src/{required}; migrate in place before selecting none.")
    for file in source.rglob("*"):
        if not file.is_file():
            continue
        relative = file.relative_to(source)
        baseline = template / relative
        content = file.read_bytes()
        if relative.parts[0] == "card-data":
            baseline = skill / "templates/fragments/opencard/server-src" / relative
        if str(relative) == "app.module.ts":
            # Default CardData registration does not make the service business-backed.
            content = re.sub(rb"^import \{ CardDataModule \} from './card-data/card-data.module';\n", b"", content, flags=re.MULTILINE)
            content = re.sub(rb"^[ \t]*imports: \[CardDataModule\],\n", b"", content, flags=re.MULTILINE)
        if baseline.is_file() and content == baseline.read_bytes():
            continue
        if domain == "server" and str(relative) == "app.module.ts" and content == health_module.read_bytes():
            continue
        raise SystemExit(f"ERROR: cannot confirm empty {domain}: customized src/{relative}; preserve business code and migrate in place before selecting none.")
for directory in [project / "src", project / "opencard/src"]:
    if not directory.exists():
        continue
    for file in directory.rglob("*"):
        if not file.is_file() or file.suffix not in (".ts", ".tsx", ".js", ".jsx"):
            continue
        content = file.read_text(encoding="utf-8")
        # The standard remote source is replaced below; custom callers need migration.
        remote = skill / "templates/fragments/opencard/src/services/card-data-source.ts"
        if file == project / "opencard/src/services/card-data-source.ts" and content == remote.read_text(encoding="utf-8"):
            continue
        calls = re.search(r"""(?:\b(?:fetch|request|get|post|put|delete|patch)\s*(?:<[^>]*>)?\(\s*|\burl\s*:\s*)['"]/api/""", content)
        if calls:
            raise SystemExit(f"ERROR: cannot confirm empty frontend callers: {file.relative_to(project)} still uses a business request; migrate in place before selecting none.")
PY
  if [[ "$REUSE_OPENCARD" == "true" ]] &&
    ! cmp -s "${OPENCARD_DIR}/src/services/card-data-source.ts" "${TEMPLATE_DIR}/src/services/card-data-source.ts" &&
    ! cmp -s "${OPENCARD_DIR}/src/services/card-data-source.ts" "${TEMPLATE_DIR}/install-assets/card-data-source.ts"; then
    echo "ERROR: customized CardData source must be migrated in place before selecting none." >&2
    exit 1
  fi
fi

if [[ "$REUSE_OPENCARD" != "true" ]]; then
  mkdir -p "$OPENCARD_DIR"

  if command -v rsync >/dev/null 2>&1; then
    rsync -a --delete \
      --exclude='node_modules/' \
      --exclude='.swc/' \
      --exclude='dist/' \
      --exclude='dist-*/' \
      --exclude='server-src/' \
      --exclude='install-assets/' \
      "$TEMPLATE_DIR/" "$OPENCARD_DIR/"
  else
    find "$OPENCARD_DIR" -mindepth 1 -maxdepth 1 -exec rm -rf {} + 2>/dev/null || true
    (
      cd "$TEMPLATE_DIR"
      find . -mindepth 1 -maxdepth 1 \
        ! -name 'node_modules' \
        ! -name '.swc' \
        ! -name 'dist' \
        ! -name 'dist-*' \
        ! -name 'server-src' \
        ! -name 'install-assets' \
        -exec cp -R {} "$OPENCARD_DIR/" \;
    )
  fi
  if [[ "$IMMERSIVE" == "true" ]]; then
    page="$OPENCARD_DIR/src/pages/index"
    cp "$TEMPLATE_DIR/install-assets/immersive/index.tsx" "$page/index.tsx"
    cat "$TEMPLATE_DIR/install-assets/immersive/index.css" >> "$page/index.css"
  fi
else
  echo "OK: reusing existing opencard UI at ${OPENCARD_DIR}"
fi

CARD_DATA_SOURCE="${OPENCARD_DIR}/src/services/card-data-source.ts"
REMOTE_CARD_DATA_SOURCE="${TEMPLATE_DIR}/src/services/card-data-source.ts"
LOCAL_CARD_DATA_SOURCE="${TEMPLATE_DIR}/install-assets/card-data-source.ts"
if [[ "$FRONTEND_ONLY" == "true" ]]; then
  if [[ "$REUSE_OPENCARD" != "true" ]] || cmp -s "$CARD_DATA_SOURCE" "$REMOTE_CARD_DATA_SOURCE"; then
    cp "$LOCAL_CARD_DATA_SOURCE" "$CARD_DATA_SOURCE"
  fi
  # Replace only the untouched starter module. Restoring it later can reuse
  # the business template without replacing this project's card UI.
  python3 - "$OPEN_APP_MODULE" "$SKILL_DIR" "$MAIN_TEMPLATE_DIR" <<'PY'
from pathlib import Path
import re
import sys
module, skill, main_template = map(Path, sys.argv[1:])
content = module.read_text(encoding="utf-8")
content = re.sub(r"^import \{ CardDataModule \} from './card-data/card-data.module';\n", "", content, flags=re.MULTILINE)
content = re.sub(r"^[ \t]*imports: \[CardDataModule\],\n", "", content, flags=re.MULTILINE)
if content == (main_template / "server/src/app.module.ts").read_text(encoding="utf-8"):
    module.write_text((skill / "templates/fragments/opencard/install-assets/health-only-app.module.ts").read_text(encoding="utf-8"), encoding="utf-8")
PY
  starter_sql="server/sql/001_create_database.sql"
  if cmp -s "${DEST_ABS}/${starter_sql}" "${MAIN_TEMPLATE_DIR}/${starter_sql}"; then
    rm "${DEST_ABS}/${starter_sql}"
    rmdir "${DEST_ABS}/server/sql" 2>/dev/null || true
  fi
elif [[ "$REUSE_OPENCARD" == "true" ]] && cmp -s "$CARD_DATA_SOURCE" "$LOCAL_CARD_DATA_SOURCE"; then
  cp "$REMOTE_CARD_DATA_SOURCE" "$CARD_DATA_SOURCE"
fi

if [[ "$REUSE_OPENCARD" != "true" ]]; then
  echo "OK: installed opencard template at ${OPENCARD_DIR}"
fi

install_server_card_data() {
if [[ ! -d "$SERVER_CARD_DATA_SRC" ]]; then
  echo "ERROR: server card-data fragment not found: $SERVER_CARD_DATA_SRC" >&2
  exit 1
fi

mkdir -p "$(dirname "$SERVER_CARD_DATA_DIR")"
if ! has_source_files "$SERVER_CARD_DATA_DIR"; then
  if command -v rsync >/dev/null 2>&1; then
    rsync -a --delete "$SERVER_CARD_DATA_SRC/" "$SERVER_CARD_DATA_DIR/"
  else
    cp -R "$SERVER_CARD_DATA_SRC/." "$SERVER_CARD_DATA_DIR/"
  fi
else
  echo "OK: preserving existing CardDataModule at ${SERVER_CARD_DATA_DIR}"
fi
echo "OK: installed server CardDataModule at ${SERVER_CARD_DATA_DIR}"

python3 - "$APP_MODULE" <<'PY'
from pathlib import Path
import re
import sys

path = Path(sys.argv[1])
content = path.read_text(encoding="utf-8")
if re.search(r"imports\s*:\s*\[[^\]]*\bCardDataModule\b", content):
    print("SKIP: CardDataModule already registered in app.module.ts")
    sys.exit(0)

card_data_import = "import { CardDataModule } from './card-data/card-data.module';"
if not re.search(r"^import\s+\{\s*CardDataModule\s*\}", content, re.MULTILINE):
    imports = list(re.finditer(r"^import .*?;\n", content, re.MULTILINE))
    if imports:
        insert_at = imports[-1].end()
        content = content[:insert_at] + card_data_import + "\n" + content[insert_at:]
    else:
        content = card_data_import + "\n" + content

if not re.search(r"@Module\(\{[\s\S]*?imports:\s*\[", content):
    content = re.sub(
        r"@Module\(\{\n",
        "@Module({\n  imports: [CardDataModule],\n",
        content,
        count=1,
    )
else:
    content = re.sub(
        r"(imports:\s*\[)",
        r"\1CardDataModule, ",
        content,
        count=1,
    )

path.write_text(content, encoding="utf-8")
print("OK: registered CardDataModule in app.module.ts")
PY

# The fragment only imports local source files. Existing service compiler
# options, aliases and include rules require no installation changes.
}

if [[ "$ROUTING_VERSION" != "2" && "$USE_CENTRAL" != "true" ]]; then
  for service_dir in "${DEST_ABS}/server" "$CLOSED_DOMAIN_SERVER_DIR"; do
    [[ -f "${service_dir}/package.json" ]] || continue
    SERVER_CARD_DATA_DIR="${service_dir}/src/card-data"
    APP_MODULE="${service_dir}/src/app.module.ts"
    SERVER_TSCONFIG="${service_dir}/tsconfig.json"
    install_server_card_data
  done
fi

python3 - "$CARD_ROUTING_CONFIG" "$SERVICE_DOMAIN" "$DEST_ABS" "$SKILL_DIR" "$MAIN_TEMPLATE_DIR" "$REUSE_OPENCARD" "$DEFAULT_CARD_TYPE" "$FRONTEND_ONLY" "$USE_CENTRAL" <<'PY'
import json
from pathlib import Path
import re
import sys

path = Path(sys.argv[1])
service_domain = sys.argv[2]
project, skill, main_template = map(Path, sys.argv[3:6])
reuse_opencard = sys.argv[6] == "true"
default_card_type = sys.argv[7]
frontend_only = sys.argv[8] == "true"
use_central = sys.argv[9] == "true"
# Preserve routing declarations and extension fields, including cardType, in every install mode.
data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
if not isinstance(data, dict):
    raise SystemExit("ERROR: card-routing.json must contain an object")
data.setdefault("version", 1)
if data["version"] == 2:
    print("OK: preserved existing v2 routes, deployment mode and artifacts")
    sys.exit(0)
if default_card_type == "post" and not reuse_opencard and "cardType" not in data:
    data["cardType"] = "post"
card_data = data.setdefault("cardData", {})
if not isinstance(card_data, dict):
    raise SystemExit("ERROR: cardData must contain an object")
card_path = card_data.setdefault("path", "/api/dy_card/data")
routes = card_data.setdefault("routes", [])
if not isinstance(routes, list) or not all(isinstance(route, str) for route in routes):
    raise SystemExit("ERROR: cardData.routes must contain an array of paths")
if use_central:
    for route in [card_path, "/api/dy_card/data"]:
        if route not in routes:
            routes.append(route)
    card_data["serviceDomain"] = service_domain
    data["version"] = 2
    data["server_deploy_mode"] = "centralized"
    artifacts = data.setdefault("serverArtifacts", {})
    if not isinstance(artifacts, dict):
        raise SystemExit("ERROR: serverArtifacts must contain an object")
    artifacts["serverFileEmpty"] = True
    artifacts["closedDomainServerFileEmpty"] = True
    closed = service_domain == "closed"
    server = data.setdefault("server", {})
    if not isinstance(server, dict):
        raise SystemExit("ERROR: server must contain an object")
    server["required"] = True
    server["artifacts"] = {"openDomain": False, "closedDomain": False, "centralized": True}
    server["routes"] = [{
        "path": card_path,
        "method": "get",
        "runtime": "centralized",
        "functionName": "cardData",
        "entry": "managed-func/functions/card-data.js",
        "isClosedDomain": closed,
    }, {
        "path": card_path,
        "method": "post",
        "runtime": "centralized",
        "functionName": "cardDataPost",
        "entry": "managed-func/functions/card-data-post.js",
        "isClosedDomain": closed,
    }]
    functions_dir = project / "managed-func/functions"
    functions_dir.mkdir(parents=True, exist_ok=True)
    function_file = functions_dir / "card-data.js"
    if not function_file.exists():
        function_file.write_text(
            "// Default centralized Feed CardData entry. Extend it with real business data and keep\n"
            "// the response contract: { success: true, data: JSON.stringify(CardData) }.\n"
            "export default async function cardData(input, ctx) {\n"
            "  return {\n"
            "    Body: { success: true, data: JSON.stringify({ __noServer: true }) },\n"
            "    Header: { 'Content-Type': 'application/json; charset=utf-8' },\n"
            "  }\n"
            "}\n",
            encoding="utf-8",
        )
    post_file = functions_dir / "card-data-post.js"
    if not post_file.exists():
        post_file.write_text(
            "import cardData from './card-data.js'\n\n"
            "export default async function cardDataPost(input, ctx) {\n"
            "  return cardData(input, ctx)\n"
            "}\n",
            encoding="utf-8",
        )
    manifest_path = project / "managed-func/manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    if not isinstance(manifest, dict) or not isinstance(manifest.get("functions", {}), dict):
        raise SystemExit("ERROR: managed-func/manifest.json must contain an object functions map")
    functions = manifest.setdefault("functions", {})
    function_name = "cardData"
    if "card-data" in functions and "cardData" not in functions:
        # Preserve the old starter's filename registration when rerunning install.
        function_name = "card-data"
        server["routes"][0].pop("functionName", None)
    functions[function_name] = {
        "http": {"path": card_path, "method": "get"},
        "is_closed_domain": closed,
    }
    functions["cardDataPost"] = {
        "http": {"path": card_path, "method": "post"},
        "is_closed_domain": closed,
    }
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    starter_sql = project / "server/sql/001_create_database.sql"
    baseline_sql = main_template / "server/sql/001_create_database.sql"
    if starter_sql.is_file() and baseline_sql.is_file() and starter_sql.read_bytes() == baseline_sql.read_bytes():
        starter_sql.unlink()
        try:
            starter_sql.parent.rmdir()
        except OSError:
            pass
    open_module = project / "server/src/app.module.ts"
    baseline_module = main_template / "server/src/app.module.ts"
    health_module = skill / "templates/fragments/opencard/install-assets/health-only-app.module.ts"
    if open_module.is_file() and baseline_module.is_file() and health_module.is_file():
        content = open_module.read_bytes()
        normalized = re.sub(rb"^import \{ CardDataModule \} from './card-data/card-data.module';\n", b"", content, flags=re.MULTILINE)
        normalized = re.sub(rb"^[ \t]*imports: \[CardDataModule\],\n", b"", normalized, flags=re.MULTILINE)
        if normalized == baseline_module.read_bytes() or content == health_module.read_bytes():
            open_module.write_bytes(health_module.read_bytes())
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"OK: initialized centralized v2 routing for serviceDomain={service_domain}; extend managed-func/functions/card-data.js")
    sys.exit(0)
if frontend_only:
    card_data["routes"] = []
    artifacts = data.setdefault("serverArtifacts", {})
    artifacts["serverFileEmpty"] = True
    artifacts["closedDomainServerFileEmpty"] = True
else:
    for route in [card_path, "/api/dy_card/data"]:
        if route not in routes:
            routes.append(route)
    field = "serverFileEmpty" if service_domain == "open" else "closedDomainServerFileEmpty"
    artifacts = data.setdefault("serverArtifacts", {})
    artifacts[field] = False
    for service, empty_field in [
        ("server", "serverFileEmpty"),
        ("closed-domain-server", "closedDomainServerFileEmpty"),
    ]:
        if empty_field in artifacts:
            continue
        service_root = project / service
        if not (service_root / "package.json").exists():
            artifacts[empty_field] = True
            continue
        # Only the unchanged health-only closed starter can be inferred empty.
        # An unclassified existing service remains required until Agent migration.
        empty = service == "closed-domain-server"
        source_root = service_root
        baseline_root = main_template / service
        source_files = [file for file in source_root.rglob("*") if file.is_file()
                        and not set(file.relative_to(source_root).parts) & {"node_modules", "dist", ".tmp"}]
        if any(not (source_root / file.relative_to(baseline_root)).is_file()
               for file in baseline_root.rglob("*") if file.is_file()):
            empty = False
        if not source_files:
            empty = False
        for file in source_files:
            relative = file.relative_to(source_root)
            if relative.parts[:2] == ("src", "card-data"):
                baseline = skill / "templates/fragments/opencard/server-src" / relative.relative_to("src")
            else:
                baseline = baseline_root / relative
            content = file.read_bytes()
            if str(relative) == "src/app.module.ts":
                content = re.sub(rb"^import \{ CardDataModule \} from './card-data/card-data.module';\n", b"", content, flags=re.MULTILINE)
                content = re.sub(rb"^[ \t]*imports: \[CardDataModule\],\n", b"", content, flags=re.MULTILINE)
            if not baseline.is_file() or content != baseline.read_bytes():
                empty = False
                break
        artifacts[empty_field] = empty
if service_domain != "none":
    card_data["serviceDomain"] = service_domain
data["server_deploy_mode"] = "none" if frontend_only else "vefaas"
path.parent.mkdir(parents=True, exist_ok=True)
path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"OK: declared cardData.serviceDomain={card_data['serviceDomain']}, server_deploy_mode={data['server_deploy_mode']} in config/card-routing.json")
PY

echo "Next step:"
echo "Synchronize root/opencard CLI declarations, actual installed versions and dev/verify/build/pack entrypoints with the delivered template."
echo "Verify custom UI states, other card routes, service dependencies and authentication manually."
echo "Restart the standard dev entrypoint after synchronization, then run the root project's full verify."
echo "pnpm dev"
