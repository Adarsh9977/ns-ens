'use client'

import React, { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Copy, Check } from "lucide-react";

const ENS_REGISTRY_ADDRESS = "0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e";
const ETH_REGISTRAR_ADDRESS = "0x57f1887a8bf19b14fc0df6fd9b2acc9af147ea85"; 

const COMMON_TEXT_KEYS = [
  "name",
  "description",
  "url",
  "avatar",
  "email",
  "com.twitter",
  "com.github",
  "com.discord",
  "notice",
  "org.telegram",
  "vnd.twitter",
] as const;

interface ENSProfileProps {
  initialENS?: string;
}

interface CoinAddresses {
  [key: string]: string;
}

interface TextRecords {
  [key: string]: string;
}

interface RawInfo {
  name?: string;
  resolvedAddr?: string | null;
  resolverAddress?: string;
}

interface SocialMediaHandles {
  twitter?: string;
  github?: string;
  discord?: string;
  telegram?: string;
}

interface AvatarInfo {
  type: 'image' | 'nft' | 'none';
  imageUrl?: string;
  nftUrl?: string;
  openseaUrl?: string;
  fallbackLabel?: string;
  originalUri?: string;
}

export default function ENSProfile({ initialENS = "" }: ENSProfileProps) {
  const router = useRouter();
  const [ens, setEns] = useState<string>(initialENS);
  const [loading, setLoading] = useState<boolean>(false);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [owner, setOwner] = useState<string | null>(null);
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);
  const [resolverAddress, setResolverAddress] = useState<string | null>(null);
  const [textRecords, setTextRecords] = useState<TextRecords>({});
  const [contentHash, setContentHash] = useState<string | null>(null);
  const [coinAddresses, setCoinAddresses] = useState<CoinAddresses>({});
  const [expiry, setExpiry] = useState<string | null>(null);
  const [raw, setRaw] = useState<RawInfo>({});
  const [error, setError] = useState<string | null>(null);
  const [socialHandles, setSocialHandles] = useState<SocialMediaHandles>({});
  const [copiedAddress, setCopiedAddress] = useState<string | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [avatarInfo, setAvatarInfo] = useState<AvatarInfo>({ type: 'none' });

  // Helper: Copy to clipboard with feedback
  async function copyToClipboard(text: string, identifier: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAddress(identifier);
      setTimeout(() => setCopiedAddress(null), 2000); // Reset after 2 seconds
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  }
  function extractSocialHandles(records: TextRecords): SocialMediaHandles {
    const handles: SocialMediaHandles = {};

    // Extract Twitter handle
    const twitterRecord = records["com.twitter"] || records["vnd.twitter"];
    if (twitterRecord) {
      handles.twitter = twitterRecord.replace(/^@/, "").trim();
    }

    // Extract GitHub handle
    if (records["com.github"]) {
      handles.github = records["com.github"].trim();
    }

    // Extract Discord handle
    if (records["com.discord"]) {
      handles.discord = records["com.discord"].trim();
    }

    // Extract Telegram handle
    if (records["org.telegram"]) {
      handles.telegram = records["org.telegram"].trim();
    }

    return handles;
  }

  // Helper: parse avatar URI and return structured avatar info
  function parseAvatarUri(avatarUri: string): AvatarInfo {
    if (!avatarUri) {
      return { type: 'none' };
    }

    // Handle NFT URIs (eip155 format: eip155:1/erc721:0x123.../456)
    const nftMatch = avatarUri.match(/^eip155:(\d+)\/erc(721|1155):0x([a-fA-F0-9]+)\/(\d+)$/);
    if (nftMatch) {
      const [, chainId, standard, contractAddress, tokenId] = nftMatch;
      const nftUrl = `https://opensea.io/assets/ethereum/${contractAddress}/${tokenId}`;
      
      return {
        type: 'nft',
        nftUrl,
        openseaUrl: nftUrl,
        fallbackLabel: `NFT #${tokenId}`,
        originalUri: avatarUri
      };
    }

    // Handle IPFS URIs
    if (avatarUri.startsWith('ipfs://')) {
      const ipfsHash = avatarUri.replace('ipfs://', '');
      const imageUrl = `https://ipfs.io/ipfs/${ipfsHash}`;
      
      return {
        type: 'image',
        imageUrl,
        originalUri: avatarUri
      };
    }

    // Handle HTTP(S) URIs
    if (avatarUri.startsWith('http://') || avatarUri.startsWith('https://')) {
      return {
        type: 'image',
        imageUrl: avatarUri,
        originalUri: avatarUri
      };
    }

    // Handle data URIs
    if (avatarUri.startsWith('data:')) {
      return {
        type: 'image',
        imageUrl: avatarUri,
        originalUri: avatarUri
      };
    }

    // Fallback for unknown formats
    return {
      type: 'image',
      imageUrl: avatarUri,
      originalUri: avatarUri
    };
  }

  // Utility: create provider (uses env RPC if provided otherwise default provider)
  function getProvider(): ethers.JsonRpcProvider | ethers.Provider {
    const rpc = "https://eth-mainnet.g.alchemy.com/v2/kWmBAEH1C7Nbe5LWMf09iNWBWogbREw2";
    if (rpc) return new ethers.JsonRpcProvider(rpc);
    return ethers.getDefaultProvider("mainnet");
  }

  async function fetchENSProfile(name: string): Promise<void> {
    setLoading(true);
    setError(null);
    setNotFound(false);
    setOwner(null);
    setResolvedAddress(null);
    setResolverAddress(null);
    setTextRecords({});
    setContentHash(null);
    setCoinAddresses({});
    setExpiry(null);
    setRaw({});
    setSocialHandles({});
    setAvatar(null);
    setAvatarInfo({ type: 'none' });

    try {
      const provider = getProvider();

      // Basic resolution
      const resolvedAddr = await provider.resolveName(name);
      console.log(resolvedAddr);
      setResolvedAddress(resolvedAddr);

      // Get resolver object
      const resolver = await (provider as any).getResolver(name);
      if (!resolver) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setResolverAddress(resolver.address);
      console.log("resolver address: ", resolver.address);

      // Owner from ENS registry contract
      try {
        const namehash = ethers.namehash(name);
        const registry = new ethers.Contract(
          ENS_REGISTRY_ADDRESS,
          ["function owner(bytes32) view returns (address)"],
          provider
        );
        const ownerAddr = await registry.owner(namehash);
        setOwner(ownerAddr);
      } catch (e) {
        // ignore owner error but record
        console.warn("owner fetch failed", e);
      }

      // Content hash (may throw on some resolver implementations)
      try {
        if (typeof (resolver as any).getContentHash === "function") {
          const cHash = await (resolver as any).getContentHash();
          setContentHash(cHash);
        } else if (typeof (resolver as any).contentHash === "function") {
          // ethers v6 sometimes exposes contentHash()
          const cHash = await (resolver as any).contentHash();
          setContentHash(cHash);
        }
      } catch (e) {
        // Not all resolvers expose contenthash; ignore
        console.warn("contenthash fetch failed", e);
      }

      // Text records
      const texts: TextRecords = {};
      for (const key of COMMON_TEXT_KEYS) {
        try {
          if (typeof resolver.getText === "function") {
            const val = await resolver.getText(key);
            if (val) texts[key] = val;
          } else if (typeof (resolver as any).text === "function") {
            const val = await (resolver as any).text(key);
            if (val) texts[key] = val;
          }
        } catch (e) {
          // skip missing
        }
      }
      setTextRecords(texts);
      
      // Extract avatar
      if (texts.avatar) {
        setAvatar(texts.avatar);
        setAvatarInfo(parseAvatarUri(texts.avatar));
      }
      
      // Extract social media handles
      const socialHandles = extractSocialHandles(texts);
      setSocialHandles(socialHandles);

      // Common coin addresses
      const coinsToTry: Record<string, number> = { ETH: 60, BTC: 0, LTC: 2 }; // coin types (EIP-2304 / SLIP-0044 mapping)
      const coinResults: CoinAddresses = {};
      for (const [label, coinType] of Object.entries(coinsToTry)) {
        try {
          // Try resolver.getAddress if available
          let addr: string | null = null;
          if (typeof resolver.getAddress === "function") {
            // ethers resolver.getAddress() returns ETH address by default
            if (coinType === 60) {
              addr = await resolver.getAddress();
            } else {
              try {
                addr = await resolver.getAddress(coinType);
              } catch (e) {
                // fallback to generic addr(coinType)
              }
            }
          }
          // Some resolver APIs use addr(coinType)
          if (!addr && typeof (resolver as any).getAddr === "function") {
            addr = await (resolver as any).getAddr(coinType);
          }
          if (!addr && typeof (resolver as any).addr === "function") {
            addr = await (resolver as any).addr(coinType);
          }
          if (addr) coinResults[label] = addr;
        } catch (e) {
          // ignore
        }
      }
      setCoinAddresses(coinResults);

      // If .eth name, try legacy registrar expiry
      if (name.toLowerCase().endsWith(".eth")) {
        try {
          const label = name.split(".")[0];
          const labelHash = ethers.keccak256(ethers.toUtf8Bytes(label)); // tokenId for registrar
          const registrar = new ethers.Contract(
            ETH_REGISTRAR_ADDRESS,
            ["function nameExpires(uint256) view returns (uint256)"],
            provider
          );
          const exp = await registrar.nameExpires(labelHash);
          // exp is a BigInt timestamp (seconds)
          if (exp && exp > 0)
            setExpiry(new Date(Number(exp) * 1000).toISOString());
        } catch (e) {
          console.warn("expiry fetch failed", e);
        }
      }

      // Raw sample of resolver contract: try to get interface info we can
      try {
        const rawInfo: RawInfo = {
          name,
          resolvedAddr,
          resolverAddress: resolver.address,
        };
        setRaw(rawInfo);
      } catch (e) {
        // ignore
      }
    } catch (e) {
      console.error(e);
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialENS) fetchENSProfile(initialENS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialENS]);

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-5xl mx-auto px-4 py-12">
        {/* Header */}
        <div className="mb-10">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-4xl font-bold text-foreground mb-2">ENS Profile Viewer</h1>
              <p className="text-muted-foreground">Search and view detailed ENS profile information</p>
            </div>
            <Button
              onClick={() => router.push('/network')}
              variant="outline"
              className="flex items-center gap-2"
            >
              🕸️ Network Graph
            </Button>
          </div>
        </div>

        {/* Search Section */}
        <Card className="mb-8">
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row gap-3">
              <Input
                value={ens}
                onChange={(e) => setEns(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && fetchENSProfile(ens)}
                placeholder="Enter an ENS name (e.g., vitalik.eth)"
              />
              <Button
                onClick={() => fetchENSProfile(ens)}
                disabled={!ens || loading}
                className="whitespace-nowrap"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="animate-spin inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full"></span>
                    Fetching...
                  </span>
                ) : (
                  "Fetch Profile"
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

        {/* Not Found Message */}
        {notFound && (
          <Card className="mb-6">
            <CardContent className="pt-6">
              <p className="font-medium">No resolver or record found</p>
              <p className="text-sm mt-1 text-muted-foreground">This ENS name may not exist or have no associated records.</p>
            </CardContent>
          </Card>
        )}

        {/* Loading Skeleton */}
        {loading && (
          <div className="space-y-6">
            {/* Skeleton Tabs */}
            <Card>
              <CardContent className="pt-6">
                <div className="flex gap-2">
                  <Skeleton className="h-10 w-20" />
                  <Skeleton className="h-10 w-24" />
                  <Skeleton className="h-10 w-20" />
                  <Skeleton className="h-10 w-20" />
                </div>
              </CardContent>
            </Card>

            {/* Skeleton Basic Info */}
            <Card>
              <CardHeader>
                <CardTitle>
                  <Skeleton className="h-6 w-48" />
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-5 w-full" />
                  </div>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-5 w-full" />
                  </div>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-5 w-full" />
                  </div>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-5 w-full" />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Skeleton Social Media */}
            <Card>
              <CardHeader>
                <CardTitle>
                  <Skeleton className="h-6 w-32" />
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-16" />
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Skeleton Crypto Addresses */}
            <Card>
              <CardHeader>
                <CardTitle>
                  <Skeleton className="h-6 w-40" />
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-14" />
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Content Grid */}
        {!loading && (resolvedAddress || owner || Object.keys(textRecords).length > 0) && (
          <Tabs defaultValue="profile" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="profile">Profile</TabsTrigger>
              <TabsTrigger value="ownership">Ownership</TabsTrigger>
              <TabsTrigger value="records">Records</TabsTrigger>
              <TabsTrigger value="debug">Debug</TabsTrigger>
            </TabsList>

            {/* Profile Tab */}
            <TabsContent value="profile" className="space-y-6">
              {/* Basic Info */}
              <CardWrapper title="Basic Information" icon="ℹ️">
                <div className="flex gap-6">
                  {/* Avatar in Left Corner */}
                  {avatarInfo.type !== 'none' && (
                    <div className="flex-shrink-0">
                      <AvatarDisplay avatarInfo={avatarInfo} ensName={ens} className="h-24 w-24" />
                    </div>
                  )}
                  
                  {/* Info Grid */}
                  <div className="flex-1">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <InfoRow label="ENS Name" value={ens || "-"} />
                      {resolvedAddress && (
                        <InfoRowCopyable
                          label="Resolved Address"
                          value={resolvedAddress}
                          onCopy={copyToClipboard}
                          isCopied={copiedAddress === "Resolved Address"}
                        />
                      )}
                      {!resolvedAddress && <InfoRow label="Resolved Address" value="-" />}
                      {resolverAddress && (
                        <InfoRowCopyable
                          label="Resolver Contract"
                          value={resolverAddress}
                          onCopy={copyToClipboard}
                          isCopied={copiedAddress === "Resolver Contract"}
                        />
                      )}
                      {!resolverAddress && <InfoRow label="Resolver Contract" value="-" />}
                      {expiry && <InfoRow label="Expiry Date" value={new Date(expiry).toLocaleDateString("en-US", { day: "2-digit", month: "long", year: "numeric" })} />}
                    </div>
                  </div>
                </div>
              </CardWrapper>

              {/* Social Media Handles */}
              {Object.keys(socialHandles).length > 0 && (
                <CardWrapper title="Social Media" icon="�">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {socialHandles.twitter && (
                      <a
                        href={`https://twitter.com/${socialHandles.twitter}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 p-3 bg-muted rounded-lg border hover:bg-muted/80 transition-colors"
                      >
                        <span className="text-xl">𝕏</span>
                        <div className="flex flex-col">
                          <p className="text-xs text-muted-foreground">Twitter</p>
                          <p className="text-sm font-medium text-foreground">@{socialHandles.twitter}</p>
                        </div>
                      </a>
                    )}
                    {socialHandles.github && (
                      <a
                        href={`https://github.com/${socialHandles.github}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 p-3 bg-muted rounded-lg border hover:bg-muted/80 transition-colors"
                      >
                        <span className="text-xl">🐙</span>
                        <div className="flex flex-col">
                          <p className="text-xs text-muted-foreground">GitHub</p>
                          <p className="text-sm font-medium text-foreground">{socialHandles.github}</p>
                        </div>
                      </a>
                    )}
                    {socialHandles.discord && (
                      <div className="flex items-center gap-3 p-3 bg-muted rounded-lg border">
                        <span className="text-xl">💬</span>
                        <div className="flex flex-col">
                          <p className="text-xs text-muted-foreground">Discord</p>
                          <p className="text-sm font-medium text-foreground">{socialHandles.discord}</p>
                        </div>
                      </div>
                    )}
                    {socialHandles.telegram && (
                      <a
                        href={`https://t.me/${socialHandles.telegram}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 p-3 bg-muted rounded-lg border hover:bg-muted/80 transition-colors"
                      >
                        <span className="text-xl">✈️</span>
                        <div className="flex flex-col">
                          <p className="text-xs text-muted-foreground">Telegram</p>
                          <p className="text-sm font-medium text-foreground">{socialHandles.telegram}</p>
                        </div>
                      </a>
                    )}
                  </div>
                </CardWrapper>
              )}

              {/* Coin Addresses */}
              {Object.keys(coinAddresses).length > 0 && (
                <CardWrapper title="Cryptocurrency Addresses" icon="💰">
                  <div className="space-y-3">
                    {Object.entries(coinAddresses).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between p-3 bg-muted rounded-lg border group hover:bg-muted/80 transition-colors">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-muted-foreground font-medium mb-1">{k}</p>
                          <p className="text-foreground text-sm break-all font-mono">{v}</p>
                        </div>
                        <button
                          onClick={() => copyToClipboard(v, k)}
                          className="ml-3 p-2 rounded-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-background"
                          title={copiedAddress === k ? "Copied!" : "Copy address"}
                        >
                          {copiedAddress === k ? (
                            <Check className="w-4 h-4 text-green-600" />
                          ) : (
                            <Copy className="w-4 h-4 text-muted-foreground" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </CardWrapper>
              )}
            </TabsContent>

            {/* Ownership Tab */}
            <TabsContent value="ownership">
              <CardWrapper title="Ownership Information" icon="🔐">
                <div className="space-y-6">
                  {owner && (
                    <div className="group">
                      <Label className="text-xs text-muted-foreground uppercase">Registry Owner</Label>
                      <div className="flex items-start gap-2 mt-2">
                        <p className="text-foreground font-medium break-all text-sm flex-1">{owner}</p>
                        <button
                          onClick={() => copyToClipboard(owner, "Registry Owner")}
                          className="p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-muted shrink-0"
                          title={copiedAddress === "Registry Owner" ? "Copied!" : "Copy"}
                        >
                          {copiedAddress === "Registry Owner" ? (
                            <Check className="w-4 h-4 text-green-600" />
                          ) : (
                            <Copy className="w-4 h-4 text-muted-foreground" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                  {!owner && (
                    <div>
                      <Label className="text-xs text-muted-foreground uppercase">Registry Owner</Label>
                      <p className="text-foreground font-medium break-all text-sm mt-2">-</p>
                    </div>
                  )}
                  {expiry && (
                    <div>
                      <Label className="text-xs text-muted-foreground uppercase">Expiration Date</Label>
                      <p className="text-foreground font-medium text-sm mt-2">
                        {new Date(expiry).toLocaleDateString("en-US", {
                          day: "2-digit",
                          month: "long",
                          year: "numeric",
                        })}
                      </p>
                      <p className="text-muted-foreground text-xs mt-1">
                        {new Date(expiry).toLocaleTimeString("en-US")}
                      </p>
                    </div>
                  )}
                  {contentHash && (
                    <div className="group">
                      <Label className="text-xs text-muted-foreground uppercase">Content Hash</Label>
                      <div className="flex items-start gap-2 mt-2">
                        <div className="p-3 bg-muted rounded-lg border font-mono text-xs text-foreground break-all flex-1">
                          {contentHash}
                        </div>
                        <button
                          onClick={() => copyToClipboard(contentHash, "Content Hash")}
                          className="p-2 rounded-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-muted shrink-0"
                          title={copiedAddress === "Content Hash" ? "Copied!" : "Copy"}
                        >
                          {copiedAddress === "Content Hash" ? (
                            <Check className="w-4 h-4 text-green-600" />
                          ) : (
                            <Copy className="w-4 h-4 text-muted-foreground" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </CardWrapper>
            </TabsContent>

            {/* Records Tab */}
            <TabsContent value="records">
              {/* Text Records */}
              {Object.keys(textRecords).length > 0 && (
                <CardWrapper title="All Text Records" icon="📝">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {Object.entries(textRecords).map(([k, v]) => (
                      <div key={k} className="border-l-2 border-primary pl-4">
                        <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">{formatLabel(k)}</p>
                        <p className="text-foreground mt-1 break-all text-sm">{v}</p>
                      </div>
                    ))}
                  </div>
                </CardWrapper>
              )}
              {Object.keys(textRecords).length === 0 && (
                <Card>
                  <CardContent className="pt-6">
                    <p className="text-muted-foreground text-center">No text records found</p>
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            {/* Debug Tab */}
            <TabsContent value="debug">
              <CardWrapper title="Raw Debug Data" icon="🔧">
                <pre className="text-xs max-h-96 overflow-auto bg-muted p-4 rounded-lg font-mono border">
                  {JSON.stringify(
                    {
                      owner,
                      resolvedAddress,
                      resolverAddress,
                      contentHash,
                      textRecords,
                      coinAddresses,
                      socialHandles,
                      expiry,
                    },
                    null,
                    2
                  )}
                </pre>
              </CardWrapper>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}

interface AvatarDisplayProps {
  avatarInfo: AvatarInfo;
  ensName: string;
  className?: string;
}

function AvatarDisplay({ avatarInfo, ensName, className = "h-16 w-16" }: AvatarDisplayProps) {
  if (avatarInfo.type === 'none') {
    return (
      <Avatar className={className}>
        <AvatarFallback className="text-lg font-bold">
          {ensName.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
    );
  }

  if (avatarInfo.type === 'nft') {
    return (
      <div className="cursor-pointer" onClick={() => avatarInfo.openseaUrl && window.open(avatarInfo.openseaUrl, '_blank')}>
        <Avatar className={className}>
          <AvatarImage 
            src={avatarInfo.imageUrl} 
            alt={avatarInfo.fallbackLabel || ensName}
            onError={(e) => {
              // If NFT image fails to load, show fallback
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
          <AvatarFallback className="text-lg font-bold">
            {avatarInfo.fallbackLabel || ensName.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
      </div>
    );
  }

  // For regular images (IPFS, HTTP, etc.)
  return (
    <Avatar className={className}>
      <AvatarImage src={avatarInfo.imageUrl} alt={ensName} />
      <AvatarFallback className="text-lg font-bold">
        {ensName.charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

interface CardWrapperProps {
  title: string;
  children: React.ReactNode;
  icon?: string;
}

function CardWrapper({ title, children, icon }: CardWrapperProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {icon && <span className="text-xl">{icon}</span>}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {children}
      </CardContent>
    </Card>
  );
}

interface InfoRowProps {
  label: string;
  value: string;
}

interface InfoRowCopyableProps extends InfoRowProps {
  onCopy: (value: string, identifier: string) => void;
  isCopied: boolean;
}

function InfoRow({ label, value }: InfoRowProps) {
  return (
    <div>
      <Label className="text-xs text-muted-foreground uppercase">{label}</Label>
      <p className="text-foreground font-medium break-all text-sm mt-2">{value}</p>
    </div>
  );
}

function InfoRowCopyable({ label, value, onCopy, isCopied }: InfoRowCopyableProps) {
  return (
    <div className="group">
      <Label className="text-xs text-muted-foreground uppercase">{label}</Label>
      <div className="flex items-start gap-2 mt-2">
        <p className="text-foreground font-medium break-all text-sm flex-1">{value}</p>
        <button
          onClick={() => onCopy(value, label)}
          className="p-1 rounded-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-muted shrink-0"
          title={isCopied ? "Copied!" : "Copy"}
        >
          {isCopied ? (
            <Check className="w-4 h-4 text-green-600" />
          ) : (
            <Copy className="w-4 h-4 text-muted-foreground" />
          )}
        </button>
      </div>
    </div>
  );
}

function formatLabel(str: string): string {
  return str
    .replace(/com\./, "")
    .replace(/vnd\./, "")
    .replace(/org\./, "")
    .replace(/([A-Z])/g, " $1")
    .trim()
    .split(" ")
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}