import { NextRequest, NextResponse } from 'next/server';
import { FriendshipService } from '@/lib/friendship-service';
import { connectToDatabase } from '@/lib/db';

export async function GET() {
  try {
    await connectToDatabase();
    const friendships = await FriendshipService.getAllFriendships();
    
    return NextResponse.json({ 
      success: true,
      friendships: friendships.map((f: any) => ({
        id: f.id,
        from: f.fromProfile.ensName,
        to: f.toProfile.ensName,
        label: f.label,
        type: f.type.toLowerCase(),
        strength: f.strength,
        sharedPlatforms: f.sharedPlatforms,
        createdAt: f.createdAt.toISOString()
      }))
    });
  } catch (error) {
    console.error('GET /api/friendships error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch friendships', details: error instanceof Error ? error.message : 'Unknown error' }, 
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();
    const { from, to, label, type = 'manual', profiles } = body;

    if (!from || !to) {
      return NextResponse.json(
        { error: 'Both from and to ENS names are required' }, 
        { status: 400 }
      );
    }

    if (from === to) {
      return NextResponse.json(
        { error: 'Cannot create friendship with self' }, 
        { status: 400 }
      );
    }

    // If profiles data is provided, sync them first
    if (profiles && Array.isArray(profiles)) {
      for (const profileData of profiles) {
        // Skip invalid profiles
        if (!profileData.name && !profileData.ensName) {
          continue;
        }

        // Extract social handles from the profile data
        const socialHandles = profileData.socialHandles || {};
        
        await FriendshipService.upsertENSProfile({
          ensName: profileData.name || profileData.ensName,
          resolvedAddress: profileData.resolvedAddress,
          avatar: profileData.avatar,
          twitterHandle: socialHandles.twitter,
          githubHandle: socialHandles.github,
          discordHandle: socialHandles.discord,
          telegramHandle: socialHandles.telegram,
          textRecords: profileData.textRecords || {},
        });
      }
    }

    // Small delay to ensure database transactions complete
    await new Promise(resolve => setTimeout(resolve, 100));

    // Create the friendship (normalize ENS names)
    const friendship = await FriendshipService.createFriendship({
      fromEns: from.toLowerCase(),
      toEns: to.toLowerCase(),
      label,
      type: type.toUpperCase() as any,
    });

    return NextResponse.json({ 
      success: true, 
      message: 'Friendship created successfully',
      friendship: {
        id: friendship.id,
        from: friendship.fromProfile.ensName,
        to: friendship.toProfile.ensName,
        label: friendship.label,
        type: friendship.type.toLowerCase(),
        strength: friendship.strength,
        createdAt: friendship.createdAt.toISOString()
      }
    });
  } catch (error) {
    console.error('POST /api/friendships error:', error);
    return NextResponse.json(
      { error: 'Failed to create friendship', details: error instanceof Error ? error.message : 'Unknown error' }, 
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'Friendship ID is required' }, 
        { status: 400 }
      );
    }

    const deletedFriendship = await FriendshipService.deleteFriendship(id);

    return NextResponse.json({ 
      success: true, 
      message: 'Friendship deleted successfully',
      friendship: {
        id: deletedFriendship.id,
        from: deletedFriendship.fromProfile.ensName,
        to: deletedFriendship.toProfile.ensName,
      }
    });
  } catch (error) {
    console.error('DELETE /api/friendships error:', error);
    return NextResponse.json(
      { error: 'Failed to delete friendship', details: error instanceof Error ? error.message : 'Unknown error' }, 
      { status: 500 }
    );
  }
}