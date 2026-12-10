\# ReachInbox – Email Outreach Platform



ReachInbox is a full-stack email outreach platform that makes it easy to compose, schedule, send, and manage emails from one dashboard.



\## Features



\- Google OAuth authentication.

\- Compose emails with multiple recipients.

\- Import email addresses from CSV and TXT files.

\- Automatic duplicate recipient removal.

\- Multiple file attachments.

\- Rich-text email editor.

\- Send emails immediately or schedule them.

\- Configure hourly sending limits and minimum delays.

\- View scheduled, sent, and failed emails.

\- Search and manage email records.

\- Background email processing using job queues.

\- Slack integration and notifications.



\## Tech Stack



\*\*Frontend:\*\* React.js, TypeScript, Vite, Tailwind CSS



\*\*Backend:\*\* Node.js, Express.js, TypeScript, Prisma ORM



\*\*Database \& Services:\*\* PostgreSQL, Redis, Elasticsearch, BullMQ



\*\*Integrations:\*\* Google OAuth, SMTP, Slack



\## Project Structure



```text

reachinbox-assignment/

├── backend/       # Backend API and email processing

├── frontend/      # React frontend application

└── README.md

```



\## Prerequisites



Install the following:



\- Node.js and npm

\- PostgreSQL

\- Redis

\- Elasticsearch

\- Git



\## Installation \& Setup



\### 1. Clone the repository



```bash

git clone YOUR\_GITHUB\_REPOSITORY\_URL

cd reachinbox-assignment

```



\### 2. Configure environment variables



Create a `.env` file inside the backend folder and configure the required database, Redis, Elasticsearch, Google OAuth, SMTP, and Slack credentials.



Configure the frontend environment file if required.



Use the environment variable names defined in the project configuration. Never commit secret credentials.



\### 3. Start required services



Make sure PostgreSQL, Redis, and Elasticsearch are running.



\### 4. Setup and start the backend



Open a terminal:



```bash

cd backend

npm install

npx prisma generate

npx prisma migrate deploy

npm run dev

```



\### 5. Setup and start the frontend



Open another terminal:



```bash

cd frontend

npm install

npm run dev

```



Open the application in your browser:



\*\*http://localhost:5173\*\*



The backend runs on \*\*http://localhost:8000\*\*.



\## Build



Backend:



```bash

cd backend

npm run build

```



Frontend:



```bash

cd frontend

npm run build

```



\## How It Works



1\. Sign in using Google.

2\. Compose an email and add recipients.

3\. Upload recipient files or enter addresses manually.

4\. Add attachments and format your message.

5\. Send immediately or schedule for later.

6\. Track scheduled, sent, and failed emails from the dashboard.



\## Author



\*\*ReachInbox – Full-Stack Email Outreach Platform\*\*

