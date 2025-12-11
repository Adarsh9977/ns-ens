'use client'

import React, { useState, useEffect, useRef } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Trash2, Plus } from "lucide-react";
import { useRouter } from 'next/navigation';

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

    // Create edges based on shared social connections
    for (let i = 0; i < validProfiles.length; i++) {
      for (let j = i + 1; j < validProfiles.length; j++) {
        const profile1 = validProfiles[i];
        const profile2 = validProfiles[j];
        
        const connections: string[] = [];
        
        // Check for shared social media platforms
        if (profile1.socialHandles.twitter && profile2.socialHandles.twitter) {
          connections.push('Twitter');
        }
        if (profile1.socialHandles.github && profile2.socialHandles.github) {
          connections.push('GitHub');
        }
        if (profile1.socialHandles.discord && profile2.socialHandles.discord) {
          connections.push('Discord');
        }
        if (profile1.socialHandles.telegram && profile2.socialHandles.telegram) {
          connections.push('Telegram');
        }

        // Add edge if there are connections
        if (connections.length > 0) {
          edges.push({
            id: `${profile1.name}-${profile2.name}`,
            from: profile1.name,
            to: profile2.name,
            label: connections.join(', '),
            arrows: 'to'
          });
        }
      }
    }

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
      });

      setProfilesData(profiles);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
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
        }
      };

      initNetwork();
    }
  }, [networkData, router]);

  // Build graph when profiles data changes
  useEffect(() => {
    if (Object.keys(profilesData).length > 0) {
      buildNetworkGraph();
    }
  }, [profilesData]);

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto px-4 py-12">
        {/* Header */}
        <div className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-4xl font-bold text-foreground mb-2">ENS Social Network</h1>
              <p className="text-muted-foreground">Visualize connections between ENS profiles based on shared social media presence</p>
            </div>
            <Button
              onClick={() => router.push('/')}
              variant="outline"
            >
              Back to Profile Viewer
            </Button>
          </div>
        </div>

        {/* ENS Names Input */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle>Enter ENS Names</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {ensNames.map((name, index) => (
              <div key={index} className="flex gap-3 items-center">
                <Input
                  value={name}
                  onChange={(e) => updateEnsName(index, e.target.value)}
                  placeholder={`ENS name ${index + 1} (e.g., vitalik.eth)`}
                  className="flex-1"
                />
                {ensNames.length > 2 && (
                  <Button
                    onClick={() => removeEnsField(index)}
                    variant="outline"
                    size="icon"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
            
            <div className="flex gap-3">
              <Button
                onClick={addEnsField}
                variant="outline"
                className="flex items-center gap-2"
              >
                <Plus className="h-4 w-4" />
                Add ENS Name
              </Button>
              <Button
                onClick={fetchAllProfiles}
                disabled={loading || ensNames.filter(n => n.trim()).length < 2}
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="animate-spin inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full"></span>
                    Building Network...
                  </span>
                ) : (
                  "Visualize Network"
                )}
              </Button>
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
                <div className="mt-4 text-sm text-muted-foreground">
                  <p>• Each node represents an ENS profile</p>
                  <p>• Edges connect profiles with shared social media platforms</p>
                  <p>• Click on any node to view the detailed profile</p>
                  <p>• Drag nodes to rearrange the network layout</p>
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
      </div>
    </div>
  );
}