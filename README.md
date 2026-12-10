# ReachInbox – Email Outreach Platform

ReachInbox is a full-stack email outreach platform that allows users to compose, schedule, send, and manage emails from a single dashboard. It uses background job processing to handle scheduled email delivery.

## Features Implemented

### Backend
- Google OAuth authentication.
- Email creation, scheduling, and sending APIs.
- Background email processing using BullMQ and Redis.
- Persistent email records using PostgreSQL and Prisma.
- Rate limiting with configurable hourly sending limits.
- Minimum delay between email sends.
- Worker-based email processing with configurable concurrency.
- Multiple recipients and file attachments.
- SMTP email delivery.
- Email search and status tracking.
- Slack integration and notifications.

### Frontend
- Google login and authentication.
- Email dashboard.
- Scheduled, sent, and failed email sections.
- Compose email interface.
- Multiple recipient support.
- CSV and TXT recipient import.
- Automatic duplicate recipient removal.
- Multiple file attachments.
- Rich-text email editor.
- Send Now and Schedule Email options.
- Hourly limit and minimum delay settings.
- Email search and management.

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS |
| Backend | Node.js, Express.js, TypeScript |
| Database | PostgreSQL, Prisma ORM |
| Queue | Redis, BullMQ |
| Search | Elasticsearch |
| Authentication | Google OAuth |
| Email | SMTP, Ethereal Email |
| Notifications | Slack |

## Project Structure

```text
reachinbox-assignment/
├── backend/
│   ├── prisma/
│   └── src/
├── frontend/
├── docker-compose.yml
├── .gitignore
└── README.md
```

## Prerequisites

Install the following:

- Node.js and npm
- Docker Desktop
- Git
- GitHub account

PostgreSQL, Redis, and Elasticsearch are required by the application and can be started using Docker Compose if configured in the project.

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/rishitha2006/reachinbox-assignment.git
cd reachinbox-assignment
```

### 2. Configure Environment Variables

Create a `.env` file inside the backend folder.

Configure the required values for:

- PostgreSQL database connection
- Redis connection
- Elasticsearch connection
- Google OAuth client ID and secret
- Google OAuth callback URL
- SMTP host, port, username, and password
- Slack integration credentials, if enabled
- Frontend application URL

Use the exact environment-variable names expected by the backend and frontend configuration.

**Never commit actual credentials or secret keys to GitHub.**

### 3. Configure Ethereal Email

Ethereal Email provides a test SMTP service for development.

1. Visit https://ethereal.email/.
2. Create a test account.
3. Copy the generated SMTP username and password.
4. Configure the SMTP host, port, username, and password in the backend `.env` file.
5. Use the SMTP settings provided by Ethereal.
6. Send a test email and check the Ethereal message preview.

Ethereal captures test emails instead of delivering them to real recipients.

### 4. Start the Required Services

From the project root:

```bash
docker compose up -d
```

Ensure PostgreSQL, Redis, and Elasticsearch are running.

### 5. Setup and Start the Backend

Open a terminal:

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Start the BullMQ worker using the worker command configured in the backend project. Keep the worker running so queued emails can be processed.

### 6. Setup and Start the Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open:

http://localhost:5173

Backend API:

http://localhost:8000

## Architecture Overview

### 1. Email Scheduling

When a user schedules an email, the backend stores the email details and scheduled time in PostgreSQL. A corresponding job is added to the BullMQ queue in Redis.

The worker processes jobs when they become eligible for execution and sends emails through the configured SMTP service.

### 2. Persistence and Restart Handling

Email information is stored in PostgreSQL, while BullMQ uses Redis to maintain queued jobs.

This allows scheduled email information and queued work to survive application-server restarts, provided Redis persistence is enabled and its data is retained.

After restarting the application, the worker reconnects to Redis and resumes processing available jobs.

### 3. Rate Limiting

The application supports configurable hourly sending limits and minimum delays between emails.

Redis is used to track sending limits and enforce delays across email processing. Jobs that cannot be sent immediately are delayed or rescheduled for later processing.

### 4. Concurrency

BullMQ workers process queued email jobs with controlled concurrency.

This helps manage multiple email jobs while respecting configured sending limits and delays.

## Application Workflow

1. Sign in using Google authentication.
2. Open the email dashboard.
3. Compose an email and add recipients.
4. Import recipients using CSV or TXT files if required.
5. Add attachments and format the email.
6. Send immediately or schedule it for later.
7. The backend queues the email for processing.
8. The worker sends the email through SMTP.
9. Track scheduled, sent, and failed emails from the dashboard.

## Build

### Backend

```bash
cd backend
npm run build
```

### Frontend

```bash
cd frontend
npm run build
```

## Assumptions, Shortcuts, and Trade-offs

- Ethereal Email is used for development and testing rather than production email delivery.
- Redis and BullMQ are used for background job processing.
- PostgreSQL stores persistent email and application data.
- Elasticsearch is used for email search functionality.
- Google OAuth requires valid application credentials and an authorized callback URL.
- Email delivery depends on the availability and configuration of the SMTP service.
- Slack notifications require valid Slack integration credentials.
- Rate limits and worker concurrency are configurable to balance delivery speed and service reliability.

## Author

**ReachInbox – Full-Stack Email Outreach Platform**

Developed as part of the Outbox Labs Software Development Engineer Intern assignment.