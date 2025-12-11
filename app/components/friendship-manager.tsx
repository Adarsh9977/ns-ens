import React, { useState } from 'react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { 
  Card, 
  CardHeader, 
  CardTitle, 
  CardContent 
} from "@/components/ui/card";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { X, Plus, UserPlus, Users } from "lucide-react";

interface AddFriendshipDialogProps {
  availableProfiles: string[];
  onAddFriendship: (from: string, to: string, label: string) => void;
  onClose: () => void;
}

export function AddFriendshipDialog({ 
  availableProfiles, 
  onAddFriendship, 
  onClose 
}: AddFriendshipDialogProps) {
  const [fromProfile, setFromProfile] = useState('');
  const [toProfile, setToProfile] = useState('');
  const [label, setLabel] = useState('Friends');
  const [useManualInput, setUseManualInput] = useState(false);
  const [manualFromEns, setManualFromEns] = useState('');
  const [manualToEns, setManualToEns] = useState('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Validate ENS name format
  const validateENSName = (name: string): { isValid: boolean; error?: string } => {
    if (!name || typeof name !== 'string') {
      return { isValid: false, error: 'ENS name is required' };
    }
    
    const trimmed = name.trim();
    if (!trimmed) {
      return { isValid: false, error: 'ENS name cannot be empty' };
    }
    
    if (!trimmed.includes('.')) {
      return { isValid: false, error: 'Invalid ENS format (must include .eth or other TLD)' };
    }
    
    if (!/^[a-zA-Z0-9-_.]+$/.test(trimmed)) {
      return { isValid: false, error: 'ENS name contains invalid characters' };
    }
    
    return { isValid: true };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationErrors([]);
    
    // Get the actual ENS names (from dropdown or manual input)
    const finalFromProfile = useManualInput ? manualFromEns.trim() : fromProfile;
    const finalToProfile = useManualInput ? manualToEns.trim() : toProfile;
    
    const errors: string[] = [];
    
    // Validate both profiles are provided
    if (!finalFromProfile || !finalToProfile) {
      errors.push('Please provide both ENS names');
    }
    
    // Validate they're not the same
    if (finalFromProfile && finalToProfile && finalFromProfile.toLowerCase() === finalToProfile.toLowerCase()) {
      errors.push('Cannot create friendship with the same ENS name');
    }
    
    // If using manual input, validate ENS format
    if (useManualInput) {
      const fromValidation = validateENSName(finalFromProfile);
      const toValidation = validateENSName(finalToProfile);
      
      if (!fromValidation.isValid) {
        errors.push(`From ENS: ${fromValidation.error}`);
      }
      if (!toValidation.isValid) {
        errors.push(`To ENS: ${toValidation.error}`);
      }
    }
    
    if (errors.length > 0) {
      setValidationErrors(errors);
      return;
    }

    onAddFriendship(finalFromProfile, finalToProfile, label);
    onClose();
  };

  const filteredToProfiles = availableProfiles.filter(p => p !== fromProfile);

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
      <Card className="w-96 max-w-[90vw] shadow-2xl border-2">
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <CardTitle className="flex items-center gap-2 text-lg">
            <UserPlus className="h-5 w-5 text-primary" />
            Add Friendship
          </CardTitle>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="hover:bg-destructive/10 hover:text-destructive focus:ring-0 focus:outline-none"
          >
            <X className="h-4 w-4" />
          </Button>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Input Mode Toggle */}
            <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
              <span className="text-sm font-medium">Input Mode</span>
              <Button
                type="button"
                variant={useManualInput ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setUseManualInput(!useManualInput);
                  setValidationErrors([]);
                  // Clear inputs when switching modes
                  if (!useManualInput) {
                    setFromProfile('');
                    setToProfile('');
                  } else {
                    setManualFromEns('');
                    setManualToEns('');
                  }
                }}
                className="text-xs focus:ring-0 focus:outline-none"
              >
                {useManualInput ? 'Manual ENS Input' : 'Select from Network'}
              </Button>
            </div>

            {/* Validation Errors */}
            {validationErrors.length > 0 && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm font-medium text-red-800 mb-1">Validation Errors:</p>
                <ul className="text-sm text-red-700 space-y-1">
                  {validationErrors.map((error, index) => (
                    <li key={index} className="flex items-center gap-2">
                      <span className="text-red-500">•</span>
                      {error}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Profile Selection - Conditional Rendering */}
            {!useManualInput ? (
              <>
                <div className="space-y-2">
                  <Label htmlFor="from-profile" className="text-sm font-medium">From Profile</Label>
              <Select value={fromProfile} onValueChange={setFromProfile}>
                <SelectTrigger className="focus:ring-0 focus:outline-none hover:bg-muted/50 transition-colors">
                  <SelectValue placeholder="Select first profile" />
                </SelectTrigger>
                <SelectContent className="focus:ring-0 focus:outline-none">
                  {availableProfiles.map(profile => (
                    <SelectItem 
                      key={profile} 
                      value={profile}
                      className="focus:ring-0 focus:outline-none hover:bg-muted cursor-pointer"
                    >
                      {profile}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

                <div className="space-y-2">
                  <Label htmlFor="to-profile" className="text-sm font-medium">To Profile</Label>
                  <Select value={toProfile} onValueChange={setToProfile}>
                    <SelectTrigger className="focus:ring-0 focus:outline-none hover:bg-muted/50 transition-colors">
                      <SelectValue placeholder="Select second profile" />
                    </SelectTrigger>
                    <SelectContent className="focus:ring-0 focus:outline-none">
                      {filteredToProfiles.map(profile => (
                        <SelectItem 
                          key={profile} 
                          value={profile}
                          className="focus:ring-0 focus:outline-none hover:bg-muted cursor-pointer"
                        >
                          {profile}
                    </SelectItem>
                  ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            ) : (
              // Manual ENS Input Mode
              <>
                <div className="space-y-2">
                  <Label htmlFor="manual-from-ens" className="text-sm font-medium">From ENS Name</Label>
                  <Input
                    id="manual-from-ens"
                    value={manualFromEns}
                    onChange={(e) => setManualFromEns(e.target.value)}
                    placeholder="e.g., vitalik.eth"
                    className="focus:ring-0 focus:outline-none hover:bg-muted/50 transition-colors"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="manual-to-ens" className="text-sm font-medium">To ENS Name</Label>
                  <Input
                    id="manual-to-ens"
                    value={manualToEns}
                    onChange={(e) => setManualToEns(e.target.value)}
                    placeholder="e.g., nick.eth"
                    className="focus:ring-0 focus:outline-none hover:bg-muted/50 transition-colors"
                  />
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label htmlFor="label" className="text-sm font-medium">Relationship Label</Label>
              <Input
                id="label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Friends, Colleagues, etc."
                className="focus:ring-0 focus:outline-none hover:bg-muted/50 transition-colors"
              />
            </div>

            <div className="flex gap-3 justify-end pt-2">
              <Button 
                type="button" 
                variant="outline" 
                onClick={onClose}
                className="focus:ring-0 focus:outline-none hover:bg-muted transition-colors"
              >
                Cancel
              </Button>
              <Button 
                type="submit"
                className="focus:ring-0 focus:outline-none hover:bg-primary/90 transition-colors"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Friendship
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

interface FriendshipListProps {
  friendships: Array<{
    id: string;
    from: string;
    to: string;
    label?: string;
    type: 'manual' | 'social' | 'mixed';
    strength?: number;
    sharedPlatforms?: string[];
  }>;
  onRemoveFriendship: (id: string, from: string, to: string) => void;
}

export function FriendshipList({ friendships, onRemoveFriendship }: FriendshipListProps) {
  const manualFriendships = friendships.filter(f => f.type === 'manual');
  const socialFriendships = friendships.filter(f => f.type === 'social');
  const mixedFriendships = friendships.filter(f => f.type === 'mixed');

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          Friendship Connections
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {manualFriendships.length > 0 && (
          <div>
            <h4 className="font-medium text-sm mb-2 text-green-600">Manual Friendships</h4>
            <div className="space-y-2">
              {manualFriendships.map(friendship => (
                <div 
                  key={friendship.id} 
                  className="flex items-center justify-between p-2 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800"
                >
                  <div className="text-sm">
                    <span className="font-medium">{friendship.from}</span>
                    <span className="mx-2 text-muted-foreground">↔</span>
                    <span className="font-medium">{friendship.to}</span>
                    {friendship.label && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        ({friendship.label})
                      </span>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onRemoveFriendship(friendship.id, friendship.from, friendship.to)}
                    className="text-red-600 hover:text-red-700 hover:bg-red-50 focus:ring-0 focus:outline-none transition-colors"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {socialFriendships.length > 0 && (
          <div>
            <h4 className="font-medium text-sm mb-2 text-blue-600">Social Media Connections</h4>
            <div className="space-y-2">
              {socialFriendships.map(friendship => (
                <div 
                  key={friendship.id} 
                  className="flex items-center justify-between p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800"
                >
                  <div className="text-sm">
                    <span className="font-medium">{friendship.from}</span>
                    <span className="mx-2 text-muted-foreground">↔</span>
                    <span className="font-medium">{friendship.to}</span>
                    {friendship.label && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        via {friendship.label}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {mixedFriendships.length > 0 && (
          <div>
            <h4 className="font-medium text-sm mb-2 text-purple-600">Mixed Connections (Social + Manual)</h4>
            <div className="space-y-2">
              {mixedFriendships.map(friendship => (
                <div 
                  key={friendship.id} 
                  className="flex items-center justify-between p-2 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-200 dark:border-purple-800"
                >
                  <div className="text-sm">
                    <span className="font-medium">{friendship.from}</span>
                    <span className="mx-2 text-muted-foreground">↔</span>
                    <span className="font-medium">{friendship.to}</span>
                    {friendship.label && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        ({friendship.label})
                      </span>
                    )}
                    {friendship.sharedPlatforms && friendship.sharedPlatforms.length > 0 && (
                      <span className="ml-2 text-xs text-muted-foreground">
                        + {friendship.sharedPlatforms.join(', ')}
                      </span>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onRemoveFriendship(friendship.id, friendship.from, friendship.to)}
                    className="text-red-600 hover:text-red-700 hover:bg-red-50 focus:ring-0 focus:outline-none transition-colors"
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {friendships.length === 0 && (
          <div className="text-center py-8 text-muted-foreground">
            <UserPlus className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <p>No friendships yet</p>
            <p className="text-sm">Add manual connections or load profiles with shared social media</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}