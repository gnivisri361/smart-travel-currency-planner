# Deployment & Maintenance Guide: Smart Travel Currency Planner

This guide outlines the production deployment strategy, environment configurations, automated database backups, security hardiness, and long-term maintenance protocols for the **Smart Travel Currency Planner** application.

---

## 1. Production Deployment Scenarios

Since this application is a full-stack node service using SQLite, it requires a persistent storage disk to host the `.db` file. The two recommended deployment architectures are:

### Option A: Virtual Private Server (VPS) - E.g., DigitalOcean, AWS EC2, Linode (Recommended)
This approach provides full control over the host environment.
1. **Node runtime environment:** Install Node.js (LTS version v18+) and npm.
2. **Process management (PM2):** Set up PM2 to manage the backend node service, enabling automatic restart on server crash or system boot:
   ```bash
   npm install -g pm2
   pm2 start server/server.js --name "travel-currency-planner"
   pm2 startup
   pm2 save
   ```
3. **Reverse Proxy (Nginx):** Install Nginx to serve the SPA static contents, proxy `/api/*` endpoints to Express, and handle secure HTTPS connections.
4. **HTTPS Encryption:** Secure client requests by installing Let's Encrypt SSL certificates using Certbot.

### Option B: Platform as a Service (PaaS) - E.g., Render, Fly.io
Deploy the Express app as a web service.
* **CRITICAL REQUIREMENT:** You must configure a **Persistent Disk Volume** (e.g., mount a 1GB volume to `/data`) and update your `.env` configuration file to place the database on that mount (e.g., `DATABASE_FILE=/data/travel_planner.db`). If a persistent volume is omitted, SQLite database changes will be lost every time the container spins down or redeploys!

---

## 2. Production Security Checklist

Ensure the following environmental variables are configured inside your production `.env` file:
* **`NODE_ENV=production`** - Standard Node warning suppressions.
* **`PORT`** - Set to a clean port (e.g., `80` or `3000`).
* **`JWT_SECRET`** - Replace the default key with a secure, cryptographically random string (e.g., 64-character hex string).
* **CORS Settings** - Modify `server.js` cors origins configuration to allow requests only from your actual domain.

---

## 3. Database Backup & Data Protection

Automated backups are handled by [backup.js](file:///c:/Users/Raji/Desktop/travel_planner/server/backup.js). The script creates a timestamped copy of the SQLite database file and rotates the history to retain the 7 most recent backups.

### Scheduling Backups
Configure a cron job on your host server to execute backups daily at midnight:

1. Edit crontab:
   ```bash
   crontab -e
   ```
2. Append the schedule line (assumes workspace is placed at `/var/www/travel_planner`):
   ```cron
   0 0 * * * cd /var/www/travel_planner && /usr/bin/node server/backup.js >> /var/log/db_backup.log 2>&1
   ```

---

## 4. Telemetry and Logging Monitoring

* **Application logs:** Use PM2 dashboard or direct logs mapping:
   ```bash
   pm2 logs travel-currency-planner
   ```
* **API rate limit audits:** Review the admin metrics page (`/api/admin/metrics`) to audit API consumption and avoid hitting external rates endpoints request limits.

---

## 5. Ongoing Maintenance Checklists

* **Monthly Security Patching:** Update dependencies to patch vulnerabilities:
   ```bash
   npm update
   ```
* **Exchange Rate Updates:** The system automatically caches live exchange rates relative to the base index. If rates fail to fetch due to network issues, the system falls back onto standard prepopulated rates, ensuring zero downtimes.
