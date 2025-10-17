# Hubli Connect

A platform connecting residents of Hubli, Karnataka with local technicians like plumbers, electricians, and other service providers.

## Features

- 🔑 Admin authentication (default login: admin/admin)
- 🔍 Browse technicians by service type
- ⭐ View technician ratings and contact details
- 👤 User authentication via Google/email
- 📧 Request system for adding new technicians
- 📱 Responsive design

## Tech Stack

- **Backend**: Node.js, Express
- **Database**: PostgreSQL (Supabase)
- **Frontend**: HTML, CSS, JavaScript
- **Authentication**: JWT with custom auth
- **Email**: Nodemailer

## Getting Started

### Prerequisites

- Node.js (v16 or higher)
- npm

### Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd hubli-connect
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up Supabase database:
   - Follow the detailed guide in `SUPABASE_SETUP.md`
   - Create a Supabase project
   - Run the SQL schema from `supabase-schema.sql`
   - Get your project URL and API key

4. Create a `.env` file based on `.env.example` and configure your environment variables:
   ```bash
   cp .env.example .env
   ```
   
   Update with your Supabase credentials:
   ```env
   SUPABASE_URL=https://your-project-ref.supabase.co
   SUPABASE_ANON_KEY=your-anon-key-here
   ```

5. Start the development server:
   ```bash
   npm run dev
   ```

6. Open your browser and visit `http://localhost:3000`

## Default Admin Credentials

- **Username**: admin
- **Password**: admin

## Project Structure

```
hubli-connect/
├── src/
│   ├── server.js          # Express server
│   └── supabase-db.js     # Supabase database manager
├── public/
│   ├── index.html         # Frontend HTML
│   ├── styles.css         # Base styling
│   ├── enhanced-styles.css # Enhanced UI styles
│   └── app.js             # Frontend JavaScript
├── supabase-schema.sql    # Database schema for Supabase
├── SUPABASE_SETUP.md      # Detailed setup guide
├── .env.example           # Environment variables template
└── package.json           # Project configuration
```

## API Endpoints

- `GET /api/technicians` - Get all technicians
- `GET /api/technicians/:service` - Get technicians by service
- `POST /api/auth/login` - Admin login
- `POST /api/technicians` - Add new technician (admin only)
- `POST /api/requests` - Submit request to add technician

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License.