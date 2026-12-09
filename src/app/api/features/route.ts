import { NextResponse } from 'next/server';
import { getSystemSettingsMap } from '@/lib/settings';
import { isSpeechCoachActiveForWatchPage } from '@/lib/sanskrit-config';

export async function GET() {
  try {
    const settingsMap = await getSystemSettingsMap();
    const settingsObj = Object.fromEntries(settingsMap.entries());
    
    const shortsEnabled = settingsMap.has('FEATURE_SHORTS') ? settingsMap.get('FEATURE_SHORTS') === 'true' : true;
    const blogEnabled = settingsMap.has('FEATURE_BLOG') ? settingsMap.get('FEATURE_BLOG') === 'true' : true;
    const scriptSwitcherEnabled = settingsMap.has('FEATURE_SCRIPT_SWITCHER') ? settingsMap.get('FEATURE_SCRIPT_SWITCHER') === 'true' : false; // TURNED OFF BY DEFAULT
    const streaksEnabled = settingsMap.has('FEATURE_GAMIFICATION_STREAKS') ? settingsMap.get('FEATURE_GAMIFICATION_STREAKS') === 'true' : true;
    const aiPronunciationEnabled = isSpeechCoachActiveForWatchPage(settingsObj);
    const roadmapEnabled = settingsMap.has('FEATURE_KNOWLEDGE_ROADMAP') ? settingsMap.get('FEATURE_KNOWLEDGE_ROADMAP') === 'true' : false; // TURNED OFF BY DEFAULT

    return NextResponse.json({ 
      shortsEnabled, 
      blogEnabled,
      scriptSwitcherEnabled,
      streaksEnabled,
      aiPronunciationEnabled,
      roadmapEnabled
    }, {
      headers: {
        // max-age: the browser reuses it across page views (NavBar fetches it on every page)
        'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=300'
      }
    });
  } catch (e) {
    return NextResponse.json({ 
      shortsEnabled: true, 
      blogEnabled: true,
      scriptSwitcherEnabled: false,
      streaksEnabled: true,
      aiPronunciationEnabled: false,
      roadmapEnabled: false
    });
  }
}
