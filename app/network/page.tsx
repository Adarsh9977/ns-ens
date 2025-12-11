'use client'

import React, { useState, useEffect, useRef } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Trash2, Plus, UserPlus, Users } from "lucide-react";
import { useRouter } from 'next/navigation';
import { FriendshipDBService as FriendshipDB, Friendship } from '@/lib/friendships-db';
import { analytics, trackPageView } from '@/lib/analytics';
import { AddFriendshipDialog, FriendshipList } from '@/app/components/friendship-manager';

interface ENSNetworkNode {
  id: string;
  label: string;
  title: string;
  color?: string;
  shape?: string;
  image?: string;
  font?: { color?: string };
  borderWidth?: number;
  shapeProperties?: { borderDashes?: number[] };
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

  // Validate ENS name format
  const validateENSName = (name: string): { isValid: boolean; error?: string } => {
    if (!name || typeof name !== 'string') {
      return { isValid: false, error: 'ENS name is required' };
    }
    
    const trimmed = name.trim();
    if (!trimmed) {
      return { isValid: false, error: 'ENS name cannot be empty' };
    }
    
    // Basic ENS format validation
    if (!trimmed.includes('.')) {
      return { isValid: false, error: 'Invalid ENS format (must include .eth or other TLD)' };
    }
    
    // Check for common invalid characters
    if (!/^[a-zA-Z0-9-_.]+$/.test(trimmed)) {
      return { isValid: false, error: 'ENS name contains invalid characters' };
    }
    
    return { isValid: true };
  };

  // Fetch ENS profile data with comprehensive error handling
  const fetchENSProfile = async (name: string): Promise<ENSProfileData> => {
    // Validate ENS name format first
    const validation = validateENSName(name);
    if (!validation.isValid) {
      return {
        name,
        error: validation.error || 'Invalid ENS name',
        socialHandles: {},
        textRecords: {}
      };
    }

    try {
      const { ethers } = await import('ethers');
      
      const rpc = "https://eth-mainnet.g.alchemy.com/v2/kWmBAEH1C7Nbe5LWMf09iNWBWogbREw2";
      const provider = new ethers.JsonRpcProvider(rpc);

      // Add timeout for RPC calls
      const resolvePromise = provider.resolveName(name);
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('ENS resolution timeout')), 10000)
      );

      const resolvedAddr = await Promise.race([resolvePromise, timeoutPromise]) as string | null;
      
      // If no address resolved, the ENS name doesn't exist
      if (!resolvedAddr) {
        return {
          name,
          error: 'ENS name not found or not registered',
          socialHandles: {},
          textRecords: {}
        };
      }

      const resolver = await (provider as any).getResolver(name);
      
      if (!resolver) {
        return {
          name,
          error: 'ENS resolver not found',
          resolvedAddress: resolvedAddr,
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
      console.error(`Error fetching ENS profile for ${name}:`, e);
      
      // Provide more specific error messages
      let errorMessage = 'Unknown error occurred';
      if (e instanceof Error) {
        if (e.message.includes('timeout')) {
          errorMessage = 'ENS resolution timed out';
        } else if (e.message.includes('network')) {
          errorMessage = 'Network error - please check your connection';
        } else if (e.message.includes('resolver')) {
          errorMessage = 'ENS resolver error';
        } else if (e.message.includes('not found') || e.message.includes('null')) {
          errorMessage = 'ENS name not found or not registered';
        } else {
          errorMessage = e.message;
        }
      }
      
      return {
        name,
        error: errorMessage,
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

  // Add manual friendship with validation
  const handleAddFriendship = async (from: string, to: string, label: string) => {
    try {
      // Validate ENS name formats
      const fromValidation = validateENSName(from);
      const toValidation = validateENSName(to);
      
      if (!fromValidation.isValid) {
        throw new Error(`Invalid 'from' ENS name: ${fromValidation.error}`);
      }
      if (!toValidation.isValid) {
        throw new Error(`Invalid 'to' ENS name: ${toValidation.error}`);
      }
      
      // Check if trying to create friendship with self
      if (from.toLowerCase().trim() === to.toLowerCase().trim()) {
        throw new Error('Cannot create friendship with the same ENS name');
      }
      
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

  // Build network graph from profiles data with enhanced error handling
  const buildNetworkGraph = () => {
    const nodes: ENSNetworkNode[] = [];
    const edges: ENSNetworkEdge[] = [];
    const allProfiles = Object.values(profilesData);
    const validProfiles = allProfiles.filter(p => !p.error);
    const errorProfiles = allProfiles.filter(p => p.error);

    // Create nodes for valid ENS profiles
    validProfiles.forEach(profile => {
      let nodeColor = '#97c2fc';
      let nodeImage = undefined;

      // Parse avatar if available
      if (profile.avatar) {
        try {
          if (profile.avatar.startsWith('http') || profile.avatar.startsWith('https')) {
            nodeImage = profile.avatar;
          } else if (profile.avatar.startsWith('ipfs://')) {
            nodeImage = `https://ipfs.io/ipfs/${profile.avatar.replace('ipfs://', '')}`;
          }
        } catch (e) {
          console.warn(`Invalid avatar URL for ${profile.name}:`, e);
        }
      }

      nodes.push({
        id: profile.name,
        label: profile.name,
        title: `${profile.name}\n${profile.resolvedAddress || 'No address resolved'}\n${Object.keys(profile.socialHandles).length} social accounts\nClick to view profile`,
        color: nodeColor,
        shape: nodeImage ? 'circularImage' : 'dot',
        image: nodeImage
      });
    });

    // Create error nodes for failed ENS lookups (in red)
    errorProfiles.forEach(profile => {
      nodes.push({
        id: profile.name,
        label: profile.name,
        title: `${profile.name}\n❌ ${profile.error}\nENS resolution failed`,
        color: '#ff6b6b', // Red for errors
        shape: 'dot',
        font: { color: '#ff6b6b' },
        borderWidth: 2,
        shapeProperties: {
          borderDashes: [5, 5] // Dashed border for error nodes
        }
      });
    });

    // Create edges from database friendships with enhanced validation
    const validProfileNames = new Set(validProfiles.map(p => p.name));
    const allProfileNames = new Set(allProfiles.map(p => p.name));
    
    friendships.forEach(friendship => {
      // Check if both profiles exist in current network (including error profiles)
      const fromInNetwork = allProfileNames.has(friendship.from);
      const toInNetwork = allProfileNames.has(friendship.to);
      
      // Only show friendships where both profiles are in the network
      if (fromInNetwork && toInNetwork) {
        const fromValid = validProfileNames.has(friendship.from);
        const toValid = validProfileNames.has(friendship.to);
        
        // Determine edge style based on profile validity and friendship type
        let edgeColor, edgeWidth, edgeLabel, edgeDashes;
        
        // If both profiles are invalid (have errors), show dashed gray edge
        if (!fromValid && !toValid) {
          edgeColor = { color: '#dc2626', highlight: '#b91c1c' }; // Red for both invalid
          edgeWidth = 1;
          edgeLabel = `${friendship.label || 'Connection'} (Both ENS invalid)`;
          edgeDashes = [5, 5];
        } 
        // If one profile is invalid, show orange dashed edge
        else if (!fromValid || !toValid) {
          edgeColor = { color: '#f59e0b', highlight: '#d97706' }; // Orange for one invalid
          edgeWidth = 2;
          edgeLabel = `${friendship.label || 'Connection'} (One ENS invalid)`;
          edgeDashes = [3, 3];
        }
        // Both profiles valid - style based on friendship type
        else {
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
            break;
          }
        }

        // Create the edge with optional dashes for invalid profiles
        const edgeConfig: any = {
          id: friendship.id,
          from: friendship.from,
          to: friendship.to,
          label: edgeLabel,
          arrows: 'to',
          color: edgeColor,
          width: edgeWidth
        };

        // Add dashes if specified (for invalid profiles)
        if (edgeDashes) {
          edgeConfig.dashes = edgeDashes;
        }

        edges.push(edgeConfig);
      }
    });

    // Update the network data (don't update friendships state to avoid loops)
    setNetworkData({ nodes, edges });
  };

  // Fetch all ENS profiles with enhanced validation
  const fetchAllProfiles = async () => {
    setLoading(true);
    setError(null);
    
    // Filter and validate ENS names
    const validNames = ensNames
      .map(name => name.trim())
      .filter(name => name !== '')
      .filter((name, index, arr) => arr.indexOf(name) === index); // Remove duplicates
    
    if (validNames.length < 1) {
      setError('Please enter at least 1 ENS name');
      setLoading(false);
      return;
    }

    // Validate each ENS name format before fetching
    const invalidNames: string[] = [];
    const validatedNames: string[] = [];
    
    validNames.forEach(name => {
      const validation = validateENSName(name);
      if (validation.isValid) {
        validatedNames.push(name);
      } else {
        invalidNames.push(`${name}: ${validation.error}`);
      }
    });

    if (invalidNames.length > 0) {
      setError(`Invalid ENS names:\n${invalidNames.join('\n')}`);
      setLoading(false);
      return;
    }

    try {
      const profiles: Record<string, ENSProfileData> = {};
      
      // Fetch all profiles in parallel with timeout
      const profilePromises = validatedNames.map(fetchENSProfile);
      const results = await Promise.all(profilePromises);
      
      let errorCount = 0;
      let successCount = 0;
      
      results.forEach(profile => {
        profiles[profile.name] = profile;
        
        // Track profile loading results
        if (profile.error) {
          errorCount++;
          analytics.trackProfileError(profile.name, profile.error);
        } else {
          successCount++;
        }
        analytics.trackProfileLoad(profile.name, !profile.error);
      });

      // Show summary of results
      if (errorCount > 0 && successCount > 0) {
        setError(`Warning: ${errorCount} ENS name(s) failed to resolve. Check the network graph for details.`);
      } else if (errorCount > 0 && successCount === 0) {
        setError(`All ${errorCount} ENS names failed to resolve. Please check the names and try again.`);
      }

      // Merge with existing profiles instead of replacing them
      setProfilesData(prev => ({ ...prev, ...profiles }));
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  };

  // Load and display all existing connections from database
  const loadExistingConnections = async () => {
    try {
      setLoading(true);
      setError(null);

      // Load all friendships from database
      const storedFriendships = await FriendshipDB.getFriendships();
      setFriendships(storedFriendships);

      if (storedFriendships.length === 0) {
        setLoading(false);
        return;
      }

      // Extract unique ENS names from all friendships
      const allEnsNames = new Set<string>();
      storedFriendships.forEach(friendship => {
        allEnsNames.add(friendship.from);
        allEnsNames.add(friendship.to);
      });

      const uniqueEnsNames = Array.from(allEnsNames);

      console.log(`Loading ${uniqueEnsNames.length} ENS profiles from existing connections...`);

      // Fetch profiles for all ENS names found in friendships
      const profiles: Record<string, ENSProfileData> = {};
      let errorCount = 0;
      let successCount = 0;

      // Fetch profiles in batches to avoid overwhelming the RPC
      const batchSize = 5;
      for (let i = 0; i < uniqueEnsNames.length; i += batchSize) {
        const batch = uniqueEnsNames.slice(i, i + batchSize);
        const batchPromises = batch.map(fetchENSProfile);
        const batchResults = await Promise.all(batchPromises);

        batchResults.forEach(profile => {
          profiles[profile.name] = profile;
          
          if (profile.error) {
            errorCount++;
            analytics.trackProfileError(profile.name, profile.error);
          } else {
            successCount++;
          }
          analytics.trackProfileLoad(profile.name, !profile.error);
        });

        // Add small delay between batches to be nice to RPC
        if (i + batchSize < uniqueEnsNames.length) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }

      // Show summary of results
      if (errorCount > 0 && successCount > 0) {
        setError(`Warning: ${errorCount} ENS name(s) from existing connections failed to resolve. Check the network graph for details.`);
      } else if (errorCount > 0 && successCount === 0) {
        setError(`All ${errorCount} ENS names from existing connections failed to resolve.`);
      }

      setProfilesData(profiles);
      
      // Analytics
      analytics.trackNetworkVisualization(successCount, storedFriendships.length);
      
      console.log(`Successfully loaded ${successCount} profiles and ${storedFriendships.length} connections from database`);
      
    } catch (error) {
      console.error('Error loading existing connections:', error);
      setError('Failed to load existing connections from database');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Track page view
    trackPageView('network');
    
    // Load existing connections automatically
    loadExistingConnections();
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
            
            {/* Status Info */}
            {Object.keys(profilesData).length > 0 && (
              <div className="bg-muted/50 rounded-lg p-3 text-sm text-muted-foreground mb-4">
                📊 Showing {Object.keys(profilesData).length} ENS profile{Object.keys(profilesData).length === 1 ? '' : 's'} 
                {Object.values(profilesData).some((p: any) => p.type === 'database') && (
                  <span className="text-blue-600 font-medium ml-2">
                    • {Object.values(profilesData).filter((p: any) => p.type === 'database').length} from database
                  </span>
                )}
                {Object.values(profilesData).some((p: any) => p.type === 'manual') && (
                  <span className="text-green-600 font-medium ml-2">
                    • {Object.values(profilesData).filter((p: any) => p.type === 'manual').length} manually added
                  </span>
                )}
              </div>
            )}

            <div className="flex gap-3 flex-wrap">
              <Button
                onClick={loadExistingConnections}
                variant="outline"
                disabled={loading}
                className="flex items-center gap-2 focus:ring-0 focus:outline-none hover:bg-muted transition-colors disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <span className="animate-spin inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full"></span>
                    Loading Connections...
                  </>
                ) : (
                  <>
                    🔄 Refresh Database Connections
                  </>
                )}
              </Button>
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
                disabled={loading || ensNames.filter(n => n.trim()).length < 1}
                className="focus:ring-0 focus:outline-none hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="animate-spin inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full"></span>
                    Adding Profiles...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    🕸️ Add More Profiles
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

        {/* Error Message with ENS-specific help */}
        {error && (
          <Card className={`mb-6 ${error.includes('Warning') ? 'border-orange-500' : 'border-destructive'}`}>
            <CardContent className="pt-6">
              <p className={`font-medium ${error.includes('Warning') ? 'text-orange-600' : 'text-destructive'}`}>
                {error.includes('Warning') ? 'Warning' : 'Error'}
              </p>
              <p className="text-sm mt-1 text-muted-foreground whitespace-pre-line">{error}</p>
              
              {/* ENS Help Information */}
              {(error.includes('ENS') || error.includes('not found') || error.includes('invalid')) && (
                <div className="mt-3 p-3 bg-muted rounded-lg">
                  <p className="text-sm font-medium mb-2">💡 ENS Troubleshooting Tips:</p>
                  <ul className="text-sm text-muted-foreground space-y-1">
                    <li>• Ensure ENS names include the domain (e.g., "vitalik.eth", not "vitalik")</li>
                    <li>• Check spelling and case sensitivity</li>
                    <li>• Verify the ENS name is registered at <a href="https://ens.domains" target="_blank" rel="noopener" className="text-blue-600 hover:underline">ens.domains</a></li>
                    <li>• Some ENS names may not have resolvers configured</li>
                    <li>• Red dotted nodes in the graph show failed ENS lookups</li>
                  </ul>
                </div>
              )}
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