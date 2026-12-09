import { FEATURES, json, PRICE, cors } from '@/lib/reelfly'
export const dynamic = 'force-dynamic'
export async function OPTIONS() { return new Response(null, { headers: cors }) }
export async function GET() { return json({ price: PRICE, currency: 'BDT', plan: 'lifetime', features: FEATURES, ready: !!process.env.REELFLY_LICENSE_KEY, mfs: process.env.REELFLY_BDGATE_CHECKOUT === 'on' && !!process.env.BDGATE_API_KEY, number: '01601688855' }) }
