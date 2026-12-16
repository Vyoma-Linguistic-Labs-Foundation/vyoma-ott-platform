import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { parseCourseCoinOverrides } from '@/lib/gamification-coins';
import { revalidatePath } from 'next/cache';
import Link from 'next/link';
import EmojiIcon from '@/app/components/EmojiIcon';

export default async function GamificationPage() {
  let nameReward = '1';
  let profileReward = '10';
  let videoReward = '2';
  let courseReward = '2';
  let quizReward = '50';
  let memorizerReward = '15';
  let coachReward = '20';
  let dailyStudyReward = '2';
  let streak7Reward = '25';
  let courseOverrides: Record<string, { courseCoins: number; episodeCoins?: number }> = {};
  let courses: { id: string; title: string; category: string | null; contentType: string }[] = [];

  try {
    const [settings, catalogCourses] = await Promise.all([
      prisma.systemSetting.findMany({
        where: {
          key: {
            in: [
              'COINS_NAME_REWARD',
              'COINS_PROFILE_REWARD',
              'COINS_VIDEO_REWARD',
              'COINS_COURSE_REWARD',
              'COINS_QUIZ_REWARD',
              'COINS_MEMORIZER_REWARD',
              'COINS_COACH_REWARD',
              'COINS_DAILY_STUDY_REWARD',
              'COINS_7DAY_STREAK_REWARD',
              'COINS_COURSE_OVERRIDES',
            ],
          },
        },
      }),
      prisma.course.findMany({
        orderBy: { title: 'asc' },
        select: { id: true, title: true, category: true, contentType: true },
      }),
    ]);

    courses = catalogCourses;

    for (const s of settings) {
      if (s.key === 'COINS_NAME_REWARD') nameReward = s.value;
      if (s.key === 'COINS_PROFILE_REWARD') profileReward = s.value;
      if (s.key === 'COINS_VIDEO_REWARD') videoReward = s.value;
      if (s.key === 'COINS_COURSE_REWARD') courseReward = s.value;
      if (s.key === 'COINS_QUIZ_REWARD') quizReward = s.value;
      if (s.key === 'COINS_MEMORIZER_REWARD') memorizerReward = s.value;
      if (s.key === 'COINS_COACH_REWARD') coachReward = s.value;
      if (s.key === 'COINS_DAILY_STUDY_REWARD') dailyStudyReward = s.value;
      if (s.key === 'COINS_7DAY_STREAK_REWARD') streak7Reward = s.value;
      if (s.key === 'COINS_COURSE_OVERRIDES') courseOverrides = parseCourseCoinOverrides(s.value);
    }
  } catch (e) {
    console.error('Failed to load gamification settings:', e);
  }

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const overrideEntries = Object.entries(courseOverrides).map(([courseId, cfg]) => ({
    courseId,
    course: courseMap.get(courseId),
    ...cfg,
  }));

  async function saveGamificationSettings(fd: FormData) {
    "use server";
    await requireAdmin();
    const entries = [
      { key: 'COINS_NAME_REWARD', value: (fd.get('nameReward') as string) || '0' },
      { key: 'COINS_PROFILE_REWARD', value: (fd.get('profileReward') as string) || '0' },
      { key: 'COINS_VIDEO_REWARD', value: (fd.get('videoReward') as string) || '0' },
      { key: 'COINS_COURSE_REWARD', value: (fd.get('courseReward') as string) || '0' },
      { key: 'COINS_QUIZ_REWARD', value: (fd.get('quizReward') as string) || '0' },
      { key: 'COINS_MEMORIZER_REWARD', value: (fd.get('memorizerReward') as string) || '0' },
      { key: 'COINS_COACH_REWARD', value: (fd.get('coachReward') as string) || '0' },
      { key: 'COINS_DAILY_STUDY_REWARD', value: (fd.get('dailyStudyReward') as string) || '0' },
      { key: 'COINS_7DAY_STREAK_REWARD', value: (fd.get('streak7Reward') as string) || '0' },
    ];

    for (const item of entries) {
      await prisma.systemSetting.upsert({
        where: { key: item.key },
        update: { value: item.value },
        create: { key: item.key, value: item.value },
      });
    }

    revalidatePath('/admin/gamification');
    revalidatePath('/profile');
  }

  async function saveCourseCoinReward(fd: FormData) {
    "use server";
    await requireAdmin();
    const courseId = ((fd.get('courseId') as string) || '').trim();
    const courseCoins = Math.max(0, parseInt((fd.get('courseCoins') as string) || '0', 10) || 0);
    const episodeCoinsRaw = parseInt((fd.get('episodeCoins') as string) || '0', 10) || 0;
    if (!courseId) return;

    const existingSetting = await prisma.systemSetting.findUnique({
      where: { key: 'COINS_COURSE_OVERRIDES' },
    });
    const current = parseCourseCoinOverrides(existingSetting?.value);
    current[courseId] = {
      courseCoins,
      ...(episodeCoinsRaw > 0 ? { episodeCoins: episodeCoinsRaw } : {}),
    };

    const serialized = JSON.stringify(current);
    await prisma.systemSetting.upsert({
      where: { key: 'COINS_COURSE_OVERRIDES' },
      update: { value: serialized },
      create: { key: 'COINS_COURSE_OVERRIDES', value: serialized },
    });

    revalidatePath('/admin/gamification');
  }

  async function removeCourseCoinReward(fd: FormData) {
    "use server";
    await requireAdmin();
    const courseId = ((fd.get('courseId') as string) || '').trim();
    if (!courseId) return;

    const existingSetting = await prisma.systemSetting.findUnique({
      where: { key: 'COINS_COURSE_OVERRIDES' },
    });
    const current = parseCourseCoinOverrides(existingSetting?.value);
    delete current[courseId];

    const serialized = JSON.stringify(current);
    await prisma.systemSetting.upsert({
      where: { key: 'COINS_COURSE_OVERRIDES' },
      update: { value: serialized },
      create: { key: 'COINS_COURSE_OVERRIDES', value: serialized },
    });

    revalidatePath('/admin/gamification');
  }

  return (
    <div style={{ paddingBottom: '60px', color: '#fff', fontFamily: 'var(--font-geist-sans), sans-serif' }}>
      {/* HEADER SECTION */}
      <div
        className="admin-header"
        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '30px' }}
      >
        <div>
          <h1 className="admin-title" style={{ fontSize: '2.4rem', fontWeight: '900', letterSpacing: '-0.5px' }}>
            Gamification & Coin Rewards
          </h1>
          <p style={{ color: '#888', marginTop: '4px' }}>
            Configure global coin rewards, daily streak bonuses, and per-course completion coin awards.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <Link
            href="/admin"
            className="btn"
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: '#fff',
              textDecoration: 'none',
            }}
          >
            ← Admin Overview
          </Link>
        </div>
      </div>

      <div className="admin-grid-2">
        {/* LEFT: GLOBAL & DAILY CONFIGURATION FORM */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div className="admin-card">
            <form action={saveGamificationSettings} style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
              <div style={settingGroup}>
                <div style={infoPane}>
                  <h3 style={settingTitle}><EmojiIcon char="✏" /> Display Name Reward</h3>
                  <p style={settingDesc}>Coins awarded when a user sets/saves their display name for the first time.</p>
                </div>
                <div style={inputContainer}>
                  <input required type="number" name="nameReward" defaultValue={nameReward} min="0" style={inputStyle} />
                  <span style={inputBadge}>COINS</span>
                </div>
              </div>

              <hr style={divider} />

              <div style={settingGroup}>
                <div style={infoPane}>
                  <h3 style={settingTitle}><EmojiIcon char="📋" /> Full Profile Completion Reward</h3>
                  <p style={settingDesc}>
                    Coins awarded when all profile details (Photo, Location, Gender, Age, and Interests) are completed.
                  </p>
                </div>
                <div style={inputContainer}>
                  <input required type="number" name="profileReward" defaultValue={profileReward} min="0" style={inputStyle} />
                  <span style={inputBadge}>COINS</span>
                </div>
              </div>

              <hr style={divider} />

              <div style={settingGroup}>
                <div style={infoPane}>
                  <h3 style={settingTitle}><EmojiIcon char="🎥" /> Video Completion Reward (Default)</h3>
                  <p style={settingDesc}>
                    Default coins awarded each time a user finishes a video/episode unit (unless overridden per course below).
                  </p>
                </div>
                <div style={inputContainer}>
                  <input required type="number" name="videoReward" defaultValue={videoReward} min="0" style={inputStyle} />
                  <span style={inputBadge}>COINS</span>
                </div>
              </div>

              <hr style={divider} />

              <div style={settingGroup}>
                <div style={infoPane}>
                  <h3 style={settingTitle}><EmojiIcon char="🎓" /> Entire Course Mastered Reward (Default)</h3>
                  <p style={settingDesc}>
                    Default bonus coins when all units in a course are completed (unless customized per course below).
                  </p>
                </div>
                <div style={inputContainer}>
                  <input required type="number" name="courseReward" defaultValue={courseReward} min="0" style={inputStyle} />
                  <span style={inputBadge}>COINS</span>
                </div>
              </div>

              <hr style={divider} />

              <div style={settingGroup}>
                <div style={infoPane}>
                  <h3 style={settingTitle}><EmojiIcon char="📝" /> Quiz Passed Reward</h3>
                  <p style={settingDesc}>
                    Coins awarded upon achieving the minimum passing score in a course assessment quiz.
                  </p>
                </div>
                <div style={inputContainer}>
                  <input required type="number" name="quizReward" defaultValue={quizReward} min="0" style={inputStyle} />
                  <span style={inputBadge}>COINS</span>
                </div>
              </div>

              <hr style={divider} />

              <div style={settingGroup}>
                <div style={infoPane}>
                  <h3 style={settingTitle}><EmojiIcon char="🧩" /> Shloka Memorizer Completion</h3>
                  <p style={settingDesc}>
                    Coins awarded each time a learner arranges a scrambled Shloka in the Memorizer Game.
                  </p>
                </div>
                <div style={inputContainer}>
                  <input required type="number" name="memorizerReward" defaultValue={memorizerReward} min="0" style={inputStyle} />
                  <span style={inputBadge}>COINS</span>
                </div>
              </div>

              <hr style={divider} />

              <div style={settingGroup}>
                <div style={infoPane}>
                  <h3 style={settingTitle}><EmojiIcon char="🎙" /> Recitation Coach Mastery</h3>
                  <p style={settingDesc}>
                    Coins awarded when a learner passes a Speech Recitation attempt with target accuracy.
                  </p>
                </div>
                <div style={inputContainer}>
                  <input required type="number" name="coachReward" defaultValue={coachReward} min="0" style={inputStyle} />
                  <span style={inputBadge}>COINS</span>
                </div>
              </div>

              <hr style={divider} />

              <div style={settingGroup}>
                <div style={infoPane}>
                  <h3 style={settingTitle}><EmojiIcon char="🔥" /> Daily Study Session Coin Reward</h3>
                  <p style={settingDesc}>
                    Daily coins awarded once per day (IST) when a signed-in user opens study material or courses.
                  </p>
                </div>
                <div style={inputContainer}>
                  <input required type="number" name="dailyStudyReward" defaultValue={dailyStudyReward} min="0" style={inputStyle} />
                  <span style={inputBadge}>COINS</span>
                </div>
              </div>

              <hr style={divider} />

              <div style={settingGroup}>
                <div style={infoPane}>
                  <h3 style={settingTitle}><EmojiIcon char="🏆" /> 7-Day Streak Milestone Bonus</h3>
                  <p style={settingDesc}>
                    Extra bonus coins awarded whenever a learner hits every 7-day study streak milestone (Day 7, 14, 21...).
                  </p>
                </div>
                <div style={inputContainer}>
                  <input required type="number" name="streak7Reward" defaultValue={streak7Reward} min="0" style={inputStyle} />
                  <span style={inputBadge}>COINS</span>
                </div>
              </div>

              <div style={{ marginTop: '16px', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '22px', textAlign: 'right' }}>
                <button type="submit" className="btn btn-primary">
                  <EmojiIcon char="💾" /> SAVE CONFIGURATIONS
                </button>
              </div>
            </form>
          </div>

          {/* COURSE-SPECIFIC COIN REWARDS PICKER */}
          <div className="admin-card">
            <h3 style={{ margin: '0 0 6px 0', fontSize: '1.25rem', fontWeight: 900 }}>
              <EmojiIcon char="🎯" /> Course-Specific Coin Rewards
            </h3>
            <p style={{ margin: '0 0 20px 0', fontSize: '0.85rem', color: '#888' }}>
              Select any specific course to award custom coins upon completion (or per completed lesson inside that course).
            </p>

            <form
              action={saveCourseCoinReward}
              style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr auto', gap: '12px', alignItems: 'end', marginBottom: '22px' }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '6px', fontWeight: 700 }}>
                  Select Respected Course
                </label>
                <select
                  required
                  name="courseId"
                  defaultValue=""
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    background: 'rgba(15, 22, 36, 0.9)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '8px',
                    color: '#fff',
                    fontSize: '0.88rem',
                  }}
                >
                  <option value="" disabled>
                    -- Choose a course --
                  </option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.contentType}
                      {c.category ? ` • ${c.category}` : ''})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '6px', fontWeight: 700 }}>
                  Completion Coins
                </label>
                <input
                  required
                  type="number"
                  name="courseCoins"
                  defaultValue="25"
                  min="0"
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    background: 'rgba(15, 22, 36, 0.9)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '8px',
                    color: '#46d369',
                    fontWeight: 700,
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '6px', fontWeight: 700 }}>
                  Per-Lesson (Optional)
                </label>
                <input
                  type="number"
                  name="episodeCoins"
                  placeholder="Default"
                  min="0"
                  style={{
                    width: '100%',
                    padding: '11px 12px',
                    background: 'rgba(15, 22, 36, 0.9)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '8px',
                    color: '#fff',
                    fontWeight: 700,
                  }}
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ padding: '11px 16px', whiteSpace: 'nowrap' }}>
                + Assign Coins
              </button>
            </form>

            <div
              style={{
                maxHeight: '320px',
                overflowY: 'auto',
                overflowX: 'auto',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.06)',
              }}
            >
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
                <thead style={{ position: 'sticky', top: 0, background: '#141923', zIndex: 2 }}>
                  <tr style={{ color: '#888', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                    <th style={{ padding: '10px 12px' }}>Course</th>
                    <th style={{ padding: '10px 12px' }}>Completion Bonus</th>
                    <th style={{ padding: '10px 12px' }}>Per-Lesson</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {overrideEntries.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ padding: '18px', textAlign: 'center', color: '#64748b' }}>
                        No course-specific overrides yet. Select a course above to assign bonus coins.
                      </td>
                    </tr>
                  ) : (
                    overrideEntries.map((entry) => (
                      <tr key={entry.courseId} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 700, color: '#fff' }}>
                            {entry.course?.title || entry.courseId}
                          </div>
                          {entry.course && (
                            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                              {entry.course.contentType}
                              {entry.course.category ? ` • ${entry.course.category}` : ''}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '10px 12px', color: '#46d369', fontWeight: 800 }}>
                          +{entry.courseCoins} Coins
                        </td>
                        <td style={{ padding: '10px 12px', color: entry.episodeCoins ? '#f26422' : '#64748b' }}>
                          {entry.episodeCoins ? `+${entry.episodeCoins} Coins` : `Global (+${videoReward})`}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                          <form action={removeCourseCoinReward} style={{ margin: 0 }}>
                            <input type="hidden" name="courseId" value={entry.courseId} />
                            <button
                              type="submit"
                              style={{
                                background: 'rgba(255, 68, 68, 0.1)',
                                border: '1px solid rgba(255, 68, 68, 0.25)',
                                color: '#ff6b6b',
                                padding: '5px 10px',
                                borderRadius: '6px',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              Remove
                            </button>
                          </form>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* RIGHT: SIDEBAR SUMMARY */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div
            className="admin-card"
            style={{
              background: 'linear-gradient(135deg, rgba(242,100,34,0.05) 0%, rgba(15,22,36,0.6) 100%)',
              border: '1px solid rgba(242,100,34,0.2)',
            }}
          >
            <h4 style={{ margin: '0 0 10px 0', fontSize: '1rem', color: '#ffaf85', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span><EmojiIcon char="💡" /></span> Gamification Policy
            </h4>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#94a3b8', lineHeight: '1.6' }}>
              Coin rewards are credited automatically upon verified completion. Course-specific rules take priority over the default global Video/Course multipliers.
            </p>
          </div>

          <div className="admin-card">
            <h4 style={{ margin: '0 0 15px 0', fontSize: '1rem', fontWeight: 800, color: '#fff' }}>
              <EmojiIcon char="⚙" /> Current Wallet Multipliers
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                <span style={{ color: '#94a3b8' }}>Name Added</span>
                <span style={{ color: '#46d369', fontWeight: 'bold' }}>+{nameReward} Coins</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                <span style={{ color: '#94a3b8' }}>Full Profile</span>
                <span style={{ color: '#46d369', fontWeight: 'bold' }}>+{profileReward} Coins</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                <span style={{ color: '#94a3b8' }}>Video Watched (Default)</span>
                <span style={{ color: '#46d369', fontWeight: 'bold' }}>+{videoReward} Coins</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                <span style={{ color: '#94a3b8' }}>Course Completed (Default)</span>
                <span style={{ color: '#46d369', fontWeight: 'bold' }}>+{courseReward} Coins</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                <span style={{ color: '#94a3b8' }}>Quiz Passed</span>
                <span style={{ color: '#46d369', fontWeight: 'bold' }}>+{quizReward} Coins</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                <span style={{ color: '#94a3b8' }}>Shloka Memorizer</span>
                <span style={{ color: '#46d369', fontWeight: 'bold' }}>+{memorizerReward} Coins</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                <span style={{ color: '#94a3b8' }}>Recitation Coach</span>
                <span style={{ color: '#46d369', fontWeight: 'bold' }}>+{coachReward} Coins</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                <span style={{ color: '#94a3b8' }}>Daily Study Session</span>
                <span style={{ color: '#46d369', fontWeight: 'bold' }}>+{dailyStudyReward} Coins</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.03)', paddingBottom: '8px' }}>
                <span style={{ color: '#94a3b8' }}>7-Day Streak Milestone</span>
                <span style={{ color: '#46d369', fontWeight: 'bold' }}>+{streak7Reward} Coins</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '4px' }}>
                <span style={{ color: '#94a3b8' }}>Course-Specific Rules</span>
                <span style={{ color: '#f26422', fontWeight: 'bold' }}>{overrideEntries.length} Active</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const settingGroup: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '20px',
};

const infoPane: React.CSSProperties = {
  flex: 1,
};

const settingTitle: React.CSSProperties = {
  margin: '0 0 5px 0',
  fontSize: '1.1rem',
  fontWeight: 800,
  color: '#fff',
};

const settingDesc: React.CSSProperties = {
  margin: 0,
  fontSize: '0.85rem',
  color: '#888',
  lineHeight: '1.4',
};

const inputContainer: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  background: 'rgba(15, 22, 36, 0.85)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: '8px',
  overflow: 'hidden',
  width: '180px',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  background: 'transparent',
  border: 'none',
  color: '#fff',
  padding: '12px 15px',
  outline: 'none',
  fontSize: '1rem',
  fontWeight: 'bold',
  textAlign: 'right',
};

const inputBadge: React.CSSProperties = {
  background: 'rgba(255,255,255,0.05)',
  color: '#888',
  padding: '12px 15px',
  fontSize: '0.75rem',
  fontWeight: 800,
  borderLeft: '1px solid rgba(255,255,255,0.1)',
};

const divider: React.CSSProperties = {
  border: 'none',
  borderTop: '1px solid rgba(255,255,255,0.06)',
  margin: 0,
};
