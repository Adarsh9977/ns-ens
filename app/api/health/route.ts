import { NextRequest, NextResponse } from 'next/server';
import { checkDatabaseHealth } from '@/lib/db';

export async function GET() {
  try {
    const health = await checkDatabaseHealth();
    
    return NextResponse.json({
      service: 'ENS Social Network API',
      database: health,
      timestamp: new Date().toISOString()
    }, {
      status: health.status === 'healthy' ? 200 : 503
    });
  } catch (error) {
    return NextResponse.json({
      service: 'ENS Social Network API',
      database: {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : 'Unknown error'
      },
      timestamp: new Date().toISOString()
    }, {
      status: 503
    });
  }
}