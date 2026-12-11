.PHONY: up down logs verify smoke package
up:
	docker compose up -d --build --wait --wait-timeout 90
down:
	docker compose down
logs:
	docker compose logs -f --tail 100 app
verify:
	npm ci
	npm run verify
smoke:
	docker compose build
	node scripts/docker-smoke.mjs
package:
	npm run build
	npm run package
