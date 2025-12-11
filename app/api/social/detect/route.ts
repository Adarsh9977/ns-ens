import { NextRequest, NextResponse } from 'next/server';
import { FriendshipService } from '@/lib/friendship-service';
import { connectToDatabase } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();
    const { profiles } = body;

    if (!profiles || !Array.isArray(profiles)) {
      return NextResponse.json(
        { error: 'Profiles array is required' }, 
        { status: 400 }
      );
    }

    // Convert profiles to the format expected by the service
    const profilesData = profiles.map((profile: any) => {
      const socialHandles = profile.socialHandles || {};
      return {
        ensName: profile.name || profile.ensName,
        resolvedAddress: profile.resolvedAddress,
        avatar: profile.avatar,
        twitterHandle: socialHandles.twitter,
        githubHandle: socialHandles.github,
        discordHandle: socialHandles.discord,
        telegramHandle: socialHandles.telegram,
        textRecords: profile.textRecords || {},
      };
    });

    // Detect social connections
    const result = await FriendshipService.detectSocialConnections(profilesData);

    return NextResponse.json({ 
      success: true,
      message: `Detected ${result.detected} connections, created ${result.created} new friendships`,
      stats: {
        detected: result.detected,
        created: result.created,
        skipped: result.detected - result.created
      },
      friendships: result.friendships.map((f: any) => ({
        id: f.id,
        from: f.fromProfile.ensName,
        to: f.toProfile.ensName,
        label: f.label,
        type: f.type.toLowerCase(),
        sharedPlatforms: f.sharedPlatforms,
        createdAt: f.createdAt.toISOString()
      }))
    });
  } catch (error) {
    console.error('POST /api/social/detect error:', error);
    return NextResponse.json(
      { error: 'Failed to detect social connections', details: error instanceof Error ? error.message : 'Unknown error' }, 
      { status: 500 }
    );
  }
}