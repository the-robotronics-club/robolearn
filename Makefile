# PYTHONPATH is cleared because a sourced ROS environment leaks packages into the virtualenv.
ROBOLEARN := env -u PYTHONPATH backend/.venv/bin/robolearn
# The same file that Docker reads: one NAME=value on each line, without quotes.
-include .env
export GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET
PORT ?= 8000

.PHONY: setup build run share dev test links playlists backup

setup: ## install everything, build the site and create the database
	python3 -m venv backend/.venv
	env -u PYTHONPATH backend/.venv/bin/pip install -q -e 'backend[dev]'
	cd frontend && npm ci --no-fund --no-audit
	$(MAKE) build
	$(ROBOLEARN) migrate

build:
	cd frontend && npm run build

run: ## upgrades the database first, if a new version needs it
	@$(ROBOLEARN) migrate
	$(ROBOLEARN) serve --port $(PORT)

share: ## a public address for the site that `make run` is serving, until you press Ctrl+C
	@command -v cloudflared >/dev/null || { echo "Install cloudflared first: https://github.com/cloudflare/cloudflared/releases"; exit 1; }
	cloudflared tunnel --no-autoupdate --url http://127.0.0.1:$(PORT)

dev: ## the same with live reload, on http://localhost:5173
	@(cd frontend && API_URL=http://127.0.0.1:$(PORT) exec node_modules/.bin/vite) & site=$$!; \
	trap 'kill $$site 2>/dev/null' EXIT INT TERM; \
	$(ROBOLEARN) serve --port $(PORT) --reload

test:
	cd frontend && npm run check
	cd backend && ./run-tests.sh

links: ## check that every tutorial is still online
	$(ROBOLEARN) check-links

backup: ## copy the database into data/backups/ now; `make run` does this every day
	$(ROBOLEARN) backup

playlists: ## fetch the list of videos in every YouTube playlist again
	$(ROBOLEARN) update-playlists
