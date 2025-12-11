'use client'

import React, { useState, useEffect, useRef } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Trash2, Plus, UserPlus, Users } from "lucide-react";
import { useRouter } from 'next/navigation';
import { FriendshipDB, Friendship } from '@/lib/friendships-db';
import { analytics, trackPageView } from '@/lib/analytics';
import { AddFriendshipDialog, FriendshipList } from '@/app/components/friendship-manager';

interface ENSNetworkNode {
  id: string;
  label: string;
  title: string;
  color?: string;
  shape?: string;
  image?: string;
}

interface ENSNetworkEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  arrows?: string;
  color?: { color: string; highlight: string } | string;
  width?: number;
}

interface ENSProfileData {
  name: string;
  resolvedAddress?: string;
  avatar?: string;
  socialHandles: {
    twitter?: string;
    github?: string;
    discord?: string;
    telegram?: string;
  };
  textRecords: Record<string, string>;
  error?: string;
}

export default function ENSNetworkPage() {
  const [ensNames, setEnsNames] = useState<string[]>(['', '']);
  const [loading, setLoading] = useState(false);
  const [networkData, setNetworkData] = useState<{nodes: ENSNetworkNode[], edges: ENSNetworkEdge[]}>({
    nodes: [],
    edges: []
  });
  const [profilesData, setProfilesData] = useState<Record<string, ENSProfileData>>({});
  const [error, setError] = useState<string | null>(null);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [socialDetectionCompleted, setSocialDetectionCompleted] = useState(false);
  
  const networkRef = useRef<HTMLDivElement>(null);
  const networkInstance = useRef<any>(null);
  const router = useRouter();

  // Add new ENS input field
  const addEnsField = () => {
    setEnsNames([...ensNames, '']);
  };

  // Remove ENS input field
  const removeEnsField = (index: number) => {
    if (ensNames.length > 2) {
      const newNames = ensNames.filter((_, i) => i !== index);
      setEnsNames(newNames);
    }
  };

  // Update ENS name at specific index
  const updateEnsName = (index: number, value: string) => {
    const newNames = [...ensNames];
    newNames[index] = value;
    setEnsNames(newNames);
  };

  // Fetch ENS profile data (reused from the main profile component)
  const fetchENSProfile = async (name: string): Promise<ENSProfileData> => {
    try {
      const { ethers } = await import('ethers');
      
      const rpc = "https://eth-mainnet.g.alchemy.com/v2/kWmBAEH1C7Nbe5LWMf09iNWBWogbREw2";
      const provider = new ethers.JsonRpcProvider(rpc);

      const resolvedAddr = await provider.resolveName(name);
      const resolver = await (provider as any).getResolver(name);
      
      if (!resolver) {
        return {
          name,
          error: 'No resolver found',
          socialHandles: {},
          textRecords: {}
        };
      }

      // Fetch text records
      const COMMON_TEXT_KEYS = [
        "name", "description", "url", "avatar", "email",
        "com.twitter", "com.github", "com.discord", "notice", "org.telegram", "vnd.twitter"
      ];

      const textRecords: Record<string, string> = {};
      for (const key of COMMON_TEXT_KEYS) {
        try {
          let val = null;
          if (typeof resolver.getText === "function") {
            val = await resolver.getText(key);
          } else if (typeof (resolver as any).text === "function") {
            val = await (resolver as any).text(key);
          }
          if (val) textRecords[key] = val;
        } catch (e) {
          // Skip missing records
        }
      }

      // Extract social handles
      const socialHandles: ENSProfileData['socialHandles'] = {};
      const twitterRecord = textRecords["com.twitter"] || textRecords["vnd.twitter"];
      if (twitterRecord) {
        socialHandles.twitter = twitterRecord.replace(/^@/, "").trim();
      }
      if (textRecords["com.github"]) {
        socialHandles.github = textRecords["com.github"].trim();
      }
      if (textRecords["com.discord"]) {
        socialHandles.discord = textRecords["com.discord"].trim();
      }
      if (textRecords["org.telegram"]) {
        socialHandles.telegram = textRecords["org.telegram"].trim();
      }

      return {
        name,
        resolvedAddress: resolvedAddr || undefined,
        avatar: textRecords.avatar,
        socialHandles,
        textRecords
      };
    } catch (e) {
      return {
        name,
        error: String(e),
        socialHandles: {},
        textRecords: {}
      };
    }
  };

  // Load friendships from database
  const loadFriendships = async () => {
    try {
      const storedFriendships = await FriendshipDB.getFriendships();
      setFriendships(storedFriendships);
    } catch (error) {
      console.error('Error loading friendships:', error);
      setFriendships([]);
    }
  };

  // Add manual friendship
  const handleAddFriendship = async (from: string, to: string, label: string) => {
    try {
      // Prepare current profiles for the API
      const profilesForAPI = Object.values(profilesData).filter(p => !p.error);
      
      const newFriendship = await FriendshipDB.addFriendship({
        from,
        to,
        label,
        type: 'manual'
      }, profilesForAPI);
      
      // Fetch profiles that might not be in our current state
      const profilesToFetch = [from, to].filter(ensName => 
        !profilesData[ensName] || profilesData[ensName].error
      );
      
      // Add new profiles to profilesData if they don't exist
      if (profilesToFetch.length > 0) {
        const newProfiles: Record<string, ENSProfileData> = {};
        
        for (const ensName of profilesToFetch) {
          try {
            const profile = await fetchENSProfile(ensName);
            newProfiles[ensName] = profile;
          } catch (error) {
            console.error(`Failed to fetch profile for ${ensName}:`, error);
            newProfiles[ensName] = {
              name: ensName,
              error: 'Failed to load profile',
              socialHandles: {},
              textRecords: {}
            };
          }
        }
        
        // Update profilesData with new profiles
        setProfilesData(prev => ({ ...prev, ...newProfiles }));
      }
      
      // Reload all friendships to get the updated state
      await loadFriendships();
      
      // Track friendship creation
      analytics.trackFriendshipCreated('manual', from, to);
      
      // Note: buildNetworkGraph() will be called automatically via useEffect when profilesData changes
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Failed to add friendship');
    }
  };

  // Remove friendship
  const handleRemoveFriendship = async (id: string, from: string, to: string) => {
    try {
      const success = await FriendshipDB.removeFriendship(id);
      if (success) {
        // Reload all friendships to get the updated state
        await loadFriendships();
        // Note: buildNetworkGraph() will be called automatically via useEffect when friendships change
      }
    } catch (error) {
      console.error('Error removing friendship:', error);
      alert('Failed to remove friendship');
    }
  };

  // Build network graph from profiles data
  const buildNetworkGraph = () => {
    const nodes: ENSNetworkNode[] = [];
    const edges: ENSNetworkEdge[] = [];
    const validProfiles = Object.values(profilesData).filter(p => !p.error);

    // Create nodes for each ENS profile
    validProfiles.forEach(profile => {
      let nodeColor = '#97c2fc';
      let nodeImage = undefined;

      // Parse avatar if available
      if (profile.avatar) {
        if (profile.avatar.startsWith('http') || profile.avatar.startsWith('https')) {
          nodeImage = profile.avatar;
        } else if (profile.avatar.startsWith('ipfs://')) {
          nodeImage = `https://ipfs.io/ipfs/${profile.avatar.replace('ipfs://', '')}`;
        }
      }

      nodes.push({
        id: profile.name,
        label: profile.name,
        title: `${profile.name}\n${profile.resolvedAddress || 'No address'}\nClick to view profile`,
        color: nodeColor,
        shape: nodeImage ? 'circularImage' : 'dot',
        image: nodeImage
      });
    });

    // Create edges from database friendships only (no local social detection)
    friendships.forEach(friendship => {
      // Check if both profiles exist in current network
      const fromExists = validProfiles.some(p => p.name === friendship.from);
      const toExists = validProfiles.some(p => p.name === friendship.to);
      
      if (fromExists && toExists) {
        let edgeColor, edgeWidth, edgeLabel;
        
        // Style edges based on friendship type
        switch (friendship.type) {
          case 'social':
            edgeColor = { color: '#2563eb', highlight: '#1d4ed8' }; // Blue for social connections
            edgeWidth = 2;
            edgeLabel = friendship.sharedPlatforms?.join(', ') || friendship.label || 'Social';
            break;
          case 'manual':
            edgeColor = { color: '#16a34a', highlight: '#15803d' }; // Green for manual friendships
            edgeWidth = 3;
            edgeLabel = friendship.label || 'Friends';
            break;
          case 'mixed':
            edgeColor = { color: '#7c3aed', highlight: '#6d28d9' }; // Purple for mixed connections
            edgeWidth = 4;
            edgeLabel = friendship.label || 'Mixed Connection';
            break;
          default:
            edgeColor = { color: '#6b7280', highlight: '#4b5563' }; // Gray for unknown
            edgeWidth = 2;
            edgeLabel = friendship.label || 'Connection';
        }

        edges.push({
          id: friendship.id,
          from: friendship.from,
          to: friendship.to,
          label: edgeLabel,
          arrows: 'to',
          color: edgeColor,
          width: edgeWidth
        });
      }
    });

    // Update the network data (don't update friendships state to avoid loops)
    setNetworkData({ nodes, edges });
  };

  // Fetch all ENS profiles
  const fetchAllProfiles = async () => {
    setLoading(true);
    setError(null);
    
    const validNames = ensNames.filter(name => name.trim() !== '');
    if (validNames.length < 2) {
      setError('Please enter at least 2 ENS names');
      setLoading(false);
      return;
    }

    try {
      const profiles: Record<string, ENSProfileData> = {};
      
      // Fetch all profiles in parallel
      const profilePromises = validNames.map(fetchENSProfile);
      const results = await Promise.all(profilePromises);
      
      results.forEach(profile => {
        profiles[profile.name] = profile;
        // Track profile loading
        analytics.trackProfileLoad(profile.name, !profile.error);
        if (profile.error) {
          analytics.trackProfileError(profile.name, profile.error);
        }
      });

      setProfilesData(profiles);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  // Load friendships on component mount
  useEffect(() => {
    loadFriendships();
    // Track page view
    trackPageView('network');
  }, []);

  // Process profiles and auto-detect social connections
  const processProfilesAndDetectConnections = async () => {
    if (Object.keys(profilesData).length === 0 || socialDetectionCompleted) return;
    
    try {
      const profilesArray = Object.values(profilesData).filter(p => !p.error);
      const result = await FriendshipDB.processProfilesAndDetectConnections(profilesArray);
      
      // Update friendships with the new data
      setFriendships(result.allFriendships);
      setSocialDetectionCompleted(true);
      
      console.log('Social detection result:', result.socialResult);
    } catch (error) {
      console.error('Error processing profiles and detecting connections:', error);
    }
  };

  // Initialize network visualization
  useEffect(() => {
    if (networkData.nodes.length > 0 && networkRef.current) {
      // Dynamically import vis.js to avoid SSR issues
      const initNetwork = async () => {
        const { DataSet } = await import('vis-data/standalone');
        const { Network } = await import('vis-network/standalone');

        const nodes = new DataSet(networkData.nodes);
        const edges = new DataSet(networkData.edges);

        const options = {
          nodes: {
            borderWidth: 2,
            shadow: true,
            size: 30,
            font: { size: 14 }
          },
          edges: {
            width: 2,
            shadow: true,
            smooth: true,
            font: { size: 12 }
          },
          physics: {
            enabled: true,
            stabilization: false,
            barnesHut: {
              gravitationalConstant: -2000,
              centralGravity: 0.3,
              springLength: 95,
              springConstant: 0.04,
              damping: 0.09
            }
          },
          interaction: {
            hover: true,
            selectConnectedEdges: false
          },
          manipulation: {
            enabled: true,
            addEdge: function(data: any, callback: any) {
              // Handle manual edge addition
              const currentProfiles = Object.values(profilesData).filter(p => !p.error);
              const fromProfile = currentProfiles.find((p: ENSProfileData) => p.name === data.from);
              const toProfile = currentProfiles.find((p: ENSProfileData) => p.name === data.to);
              
              if (fromProfile && toProfile && data.from !== data.to) {
                handleAddFriendship(data.from, data.to, 'Friends');
              }
              callback(null); // Cancel the default edge addition
            },
            deleteEdge: function(data: any, callback: any) {
              // Handle manual edge deletion
              data.edges.forEach((edgeId: string) => {
                const friendship = friendships.find((f: Friendship) => f.id === edgeId);
                if (friendship && friendship.type === 'manual') {
                  handleRemoveFriendship(friendship.id, friendship.from, friendship.to);
                }
              });
              callback(null); // Cancel the default edge deletion
            }
          }
        };

        if (networkRef.current) {
          networkInstance.current = new Network(networkRef.current, { nodes, edges }, options);

          // Handle node clicks - navigate to profile page
          networkInstance.current.on("click", (params: any) => {
            if (params.nodes.length > 0) {
              const nodeId = params.nodes[0];
              router.push(`/?ens=${encodeURIComponent(nodeId)}`);
            }
          });

          // Handle right-click context menu
          networkInstance.current.on("oncontext", (params: any) => {
            params.event.preventDefault();
            
            if (params.nodes.length === 0 && params.edges.length > 0) {
              // Right-clicked on edge - show delete option for manual friendships
              const edgeId = params.edges[0];
              const friendship = friendships.find(f => f.id === edgeId);
              
              if (friendship && friendship.type === 'manual') {
                const shouldDelete = confirm(`Delete friendship between ${friendship.from} and ${friendship.to}?`);
                if (shouldDelete) {
                  handleRemoveFriendship(friendship.id, friendship.from, friendship.to);
                }
              }
            }
          });
        }
      };

      initNetwork();
    }
  }, [networkData, router]);

  // Reset social detection when profiles change significantly
  useEffect(() => {
    setSocialDetectionCompleted(false);
  }, [Object.keys(profilesData).length]);

  // Auto-detect social connections when profiles are loaded (only once)
  useEffect(() => {
    if (Object.keys(profilesData).length > 0 && !socialDetectionCompleted) {
      processProfilesAndDetectConnections();
    }
  }, [profilesData, socialDetectionCompleted]);

  // Rebuild graph when friendships or profiles change
  useEffect(() => {
    if (Object.keys(profilesData).length > 0) {
      buildNetworkGraph();
    }
  }, [friendships, profilesData]);

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto px-4 py-12">
        {/* Header */}
        <div className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-4xl font-bold text-foreground mb-2">
                ENS Social Network
              </h1>
              <p className="text-muted-foreground text-lg">Visualize connections between ENS profiles based on shared social media presence</p>
            </div>
            <Button
              onClick={() => router.push('/')}
              variant="outline"
              className="focus:ring-0 focus:outline-none hover:bg-muted transition-colors"
            >
              ← Back
            </Button>
          </div>
        </div>

        {/* ENS Names Input */}
        <Card className="mb-8 shadow-sm border-2">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2">
              📝 Enter ENS Names
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {ensNames.map((name, index) => (
              <div key={index} className="flex gap-3 items-center">
                <Input
                  value={name}
                  onChange={(e) => updateEnsName(index, e.target.value)}
                  placeholder={`ENS name ${index + 1} (e.g., vitalik.eth)`}
                  className="flex-1 focus:ring-0 focus:outline-none hover:bg-muted/50 transition-colors"
                />
                {ensNames.length > 2 && (
                  <Button
                    onClick={() => removeEnsField(index)}
                    variant="outline"
                    size="icon"
                    className="focus:ring-0 focus:outline-none hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
            
            <div className="flex gap-3 flex-wrap">
              <Button
                onClick={addEnsField}
                variant="outline"
                className="flex items-center gap-2 focus:ring-0 focus:outline-none hover:bg-muted transition-colors"
              >
                <Plus className="h-4 w-4" />
                Add ENS Name
              </Button>
              <Button
                onClick={fetchAllProfiles}
                disabled={loading || ensNames.filter(n => n.trim()).length < 2}
                className="focus:ring-0 focus:outline-none hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="animate-spin inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full"></span>
                    Building Network...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    🕸️ Visualize Network
                  </span>
                )}
              </Button>
              {Object.keys(profilesData).length >= 2 && (
                <Button
                  onClick={() => setShowAddDialog(true)}
                  variant="outline"
                  className="flex items-center gap-2 focus:ring-0 focus:outline-none hover:bg-green-50 hover:text-green-700 hover:border-green-200 transition-colors"
                >
                  <UserPlus className="h-4 w-4" />
                  Add Friendship
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Error Message */}
        {error && (
          <Card className="mb-6 border-destructive">
            <CardContent className="pt-6">
              <p className="font-medium text-destructive">Error</p>
              <p className="text-sm mt-1 text-muted-foreground">{error}</p>
            </CardContent>
          </Card>
        )}

        {/* Loading State */}
        {loading && (
          <Card className="mb-6">
            <CardContent className="pt-6">
              <div className="space-y-4">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-64 w-full" />
              </div>
            </CardContent>
          </Card>
        )}

        {/* Friendship Management */}
        {!loading && Object.keys(profilesData).length > 0 && (
          <div className="mb-6 space-y-4">
            <FriendshipList 
              friendships={friendships}
              onRemoveFriendship={handleRemoveFriendship}
            />
            
            {/* Management Actions */}
            <Card>
              <CardContent className="pt-6">
                <div className="flex gap-3 items-center">
                  <Button
                    onClick={async () => {
                      try {
                        await FriendshipDB.clearAllFriendships();
                        await loadFriendships();
                        buildNetworkGraph();
                      } catch (error) {
                        console.error('Error clearing friendships:', error);
                        alert('Failed to clear friendships');
                      }
                    }}
                    variant="outline"
                    className="text-red-600 border-red-200 hover:bg-red-50 focus:ring-0 focus:outline-none"
                  >
                    Clear All Manual Friendships
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    This will remove all manually added friendships but keep social media connections
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Network Visualization */}
        {!loading && networkData.nodes.length > 0 && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  🕸️ Social Network Graph
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div 
                  ref={networkRef}
                  style={{ width: '100%', height: '600px' }}
                  className="border rounded-lg"
                />
                <div className="mt-4 space-y-2">
                  <div className="text-sm text-muted-foreground">
                    <p>• Each node represents an ENS profile</p>
                    <p>• <span className="text-blue-600">Blue edges</span> show shared social media connections</p>
                    <p>• <span className="text-green-600">Green edges</span> show manual friendships you've added</p>
                    <p>• <span className="text-purple-600">Purple edges</span> show combined social + manual connections</p>
                    <p>• Click on any node to view the detailed profile</p>
                    <p>• Drag nodes to rearrange the network layout</p>
                    <p>• Use the "Add Friendship" button to create manual connections</p>
                    <p>• Right-click on green edges to delete manual friendships</p>
                  </div>
                  
                  <div className="text-xs text-muted-foreground bg-muted/30 p-2 rounded">
                    <strong>Network Stats:</strong> {networkData.nodes.length} profiles, {networkData.edges.length} connections
                    {friendships.length > 0 && (
                      <span className="ml-2">
                        ({friendships.filter(f => f.type === 'manual').length} manual, {friendships.filter(f => f.type === 'social').length} social)
                      </span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Profile Summary */}
            <Card>
              <CardHeader>
                <CardTitle>Profile Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Object.values(profilesData).map(profile => (
                    <div
                      key={profile.name}
                      onClick={() => router.push(`/?ens=${encodeURIComponent(profile.name)}`)}
                      className="p-4 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors"
                    >
                      <div className="font-medium text-sm mb-2">{profile.name}</div>
                      {profile.error ? (
                        <div className="text-xs text-destructive">Error: {profile.error}</div>
                      ) : (
                        <div className="space-y-1 text-xs text-muted-foreground">
                          {profile.resolvedAddress && (
                            <div>Address: {profile.resolvedAddress.slice(0, 10)}...</div>
                          )}
                          <div className="flex gap-2">
                            {profile.socialHandles.twitter && <span>𝕏</span>}
                            {profile.socialHandles.github && <span>🐙</span>}
                            {profile.socialHandles.discord && <span>💬</span>}
                            {profile.socialHandles.telegram && <span>✈️</span>}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* No Data State */}
        {!loading && networkData.nodes.length === 0 && Object.keys(profilesData).length === 0 && (
          <Card>
            <CardContent className="pt-6">
              <div className="text-center py-12">
                <div className="text-6xl mb-4">🕸️</div>
                <h3 className="text-lg font-medium mb-2">No Network Data</h3>
                <p className="text-muted-foreground">Enter ENS names above to visualize their social network connections</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Add Friendship Dialog */}
        {showAddDialog && (
          <AddFriendshipDialog
            availableProfiles={Object.keys(profilesData).filter(name => !profilesData[name].error)}
            onAddFriendship={handleAddFriendship}
            onClose={() => setShowAddDialog(false)}
          />
        )}
      </div>
    </div>
  );
}