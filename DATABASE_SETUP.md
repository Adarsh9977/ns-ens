# ENS Social Network - Database Setup

This application now uses PostgreSQL to store friendship connections and ENS profile data.

## Database Schema

### ENS Profiles (`ens_profiles`)
- Basic profile information (ENS name, resolved address, avatar)
- Social media handles (Twitter, GitHub, Discord, Telegram)
- Text records as JSON
- Timestamps for creation, updates, and last sync

### Friendships (`friendships`)
- Connections between ENS profiles
- Types: MANUAL (user-added), SOCIAL (auto-detected), MIXED (both)
- Connection strength and shared platforms
- Relationship labels and metadata

### Activity Log (`friendship_activities`)
- Tracks all friendship changes
- Actions: CREATED, UPDATED, DELETED, SOCIAL_DETECTED, SOCIAL_LOST

## Setup Instructions

### 1. Database Configuration

Update your `.env` file with your PostgreSQL connection string:

```bash
DATABASE_URL="postgresql://username:password@host:port/database?schema=public"
```

### 2. Install Dependencies

```bash
pnpm install
```

### 3. Setup Database

Run the setup script to create tables and generate the Prisma client:

```bash
pnpm db:setup
```

Or manually:

```bash
pnpm db:generate  # Generate Prisma client
pnpm db:push      # Create/update database tables
```

### 4. Start the Application

```bash
pnpm dev
```

### 5. Test Database Connection

Visit: http://localhost:3000/api/health

## API Endpoints

### Friendships
- `GET /api/friendships` - Get all friendships
- `POST /api/friendships` - Create a new friendship
- `DELETE /api/friendships?id={id}` - Delete a friendship

### Profiles
- `POST /api/profiles/sync` - Sync ENS profiles to database
- `GET /api/profiles/sync?ensName={name}` - Get specific profile with friendships

### Social Detection
- `POST /api/social/detect` - Auto-detect social media connections

### Health Check
- `GET /api/health` - Database and service health status

## Features

### Automatic Social Detection
When you load ENS profiles, the system automatically:
1. Syncs profile data to the database
2. Detects shared social media connections
3. Creates SOCIAL type friendships for shared platforms

### Manual Friendship Management
- Add custom friendship connections
- Label relationships (Friends, Colleagues, etc.)
- Remove friendships through the UI

### Mixed Connections
When a manual friendship is added between profiles that already have social connections, it becomes a MIXED type, showing both the manual label and detected social platforms.

### Data Persistence
All friendship data is now stored in PostgreSQL instead of localStorage, providing:
- Better performance
- Data consistency
- Backup and recovery capabilities
- Advanced querying and analytics

## Database Management

### View Data
```bash
pnpm db:studio  # Opens Prisma Studio in browser
```

### Reset Database (Development Only)
```bash
npx prisma db push --force-reset
```

### Migration (Production)
```bash
npx prisma migrate dev --name init
npx prisma migrate deploy
```

## Troubleshooting

### Connection Issues
1. Verify your DATABASE_URL is correct
2. Check if PostgreSQL is running
3. Test connection permissions
4. Check firewall settings for remote databases

### Schema Issues
1. Run `pnpm db:generate` to regenerate the Prisma client
2. Run `pnpm db:push` to sync schema changes
3. Check for conflicting migrations

### Data Migration
If you have existing localStorage data, it will be automatically migrated to the database when you first load the application.