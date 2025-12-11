# ENS Social Network Visualizer

A Next.js application that visualizes social connections between ENS (Ethereum Name Service) profiles and allows users to manage custom friendship relationships.

## Features

### 🔍 ENS Profile Analysis
- Fetch and display ENS profile information
- Resolve ENS names to Ethereum addresses
- Extract social media handles (Twitter, GitHub, Discord, Telegram)
- Display avatars and text records

### 🕸️ Network Visualization
- Interactive network graph using vis-network
- Visual representation of ENS profiles as nodes
- Automatic detection of social media connections
- Drag-and-drop network layout manipulation

### 👥 Friendship Management
- **Add Manual Friendships**: Create custom connections between any two ENS profiles
- **Delete Friendships**: Remove manual connections you've created
- **Persistent Storage**: All friendships stored in browser localStorage
- **Visual Differentiation**: 
  - 🔵 Blue edges for social media connections
  - 🟢 Green edges for manual friendships
  - 🟣 Purple edges for combined social + manual connections

### 🎯 Interactive Features
- Click nodes to view detailed profiles
- Right-click edges to delete manual friendships
- Add friendship dialog with profile selection
- Real-time network updates

## Getting Started

1. **Install Dependencies**
```bash
pnpm install
```

2. **Run Development Server**
```bash
pnpm dev
```

3. **Open Application**
Open [http://localhost:3000](http://localhost:3000) in your browser

## Usage Guide

### Basic Network Creation
1. Navigate to the Network page
2. Enter 2+ ENS names (e.g., `vitalik.eth`, `ens.eth`)
3. Click "Visualize Network"
4. View automatic connections based on shared social media

### Managing Friendships
1. **Add Friendship**: Click "Add Friendship" button, select two profiles, add optional label
2. **Remove Friendship**: Right-click on green edges or use the friendship list
3. **View All Connections**: Check the "Friendship Connections" panel

### Network Interaction
- **Navigate**: Drag nodes to rearrange the layout
- **Profile Details**: Click any node to view full profile
- **Edge Information**: Hover over edges to see connection details

## Technical Implementation

### Architecture
- **Frontend**: Next.js 16 with TypeScript
- **Styling**: Tailwind CSS + Radix UI components
- **Network Visualization**: vis-network library
- **ENS Integration**: ethers.js for blockchain interaction
- **Storage**: Browser localStorage for persistence

### Data Models
```typescript
interface Friendship {
  id: string;
  from: string; // ENS name
  to: string;   // ENS name  
  label?: string;
  createdAt: string;
  type: 'manual' | 'social';
}
```

### API Endpoints
- `GET /api/friendships` - Retrieve all friendships
- `POST /api/friendships` - Create new friendship
- `DELETE /api/friendships` - Remove friendship

### Storage
Friendships are stored in browser localStorage using the `FriendshipDB` utility class. This provides:
- Persistence across browser sessions
- Conflict detection for duplicate relationships
- Efficient queries by ENS name
- Local-first data management

### Network Visualization Features
- **Dynamic Edge Creation**: Add relationships through UI or drag-and-drop
- **Context Menus**: Right-click interactions for edge management  
- **Visual Differentiation**: Color-coded edge types
- **Real-time Updates**: Immediate graph updates when relationships change
- **Interactive Physics**: Drag nodes to rearrange layout

## Development

### Project Structure
```
/app
  /components/
    friendship-manager.tsx    # UI for managing relationships
  /network/
    page.tsx                 # Main network visualization
  /api/friendships/
    route.ts                # REST API endpoints
/lib
  friendships.ts            # Data models and storage logic
  demo-data.ts             # Demo data utilities
/components/ui/            # Reusable UI components
```

### Key Dependencies
```json
{
  "vis-network": "^10.0.2",        // Network visualization
  "vis-data": "^8.0.3",           // Data management for vis
  "ethers": "^6.16.0",            // Ethereum/ENS integration
  "@radix-ui/react-*": "^2.*",    // UI components
  "next": "16.0.8",               // React framework
  "typescript": "^5"              // Type safety
}
```

## Contributing

1. Fork the repository
2. Create feature branch: `git checkout -b feature-name`
3. Commit changes: `git commit -am 'Add feature'`
4. Push to branch: `git push origin feature-name`
5. Submit a Pull Request

## License

This project is open source and available under the [MIT License](LICENSE).
