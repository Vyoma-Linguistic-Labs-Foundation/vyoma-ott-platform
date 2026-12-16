import prisma from '@/lib/prisma';
import { redirect } from 'next/navigation';
import QuizEngine from '@/app/components/QuizEngine';
import NavBar from '@/app/components/NavBar';
import { isCourseAdminRole } from '@/lib/course-visibility';

// Rendered per request (as before): the root layout no longer forces dynamic rendering, and this
// page reads the database, which is not available at build time. Opt in to caching deliberately.
export const dynamic = 'force-dynamic';

export default async function QuizPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  let courseId = params.id;

  // Self-healing URI decoding fallback to handle special characters in Course IDs
  if (courseId && courseId.includes('%')) {
    try {
      courseId = decodeURIComponent(courseId);
    } catch (e) {}
  }

  const { getCurrentUser } = await import('@/lib/auth');
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const course = await prisma.course.findUnique({ where: { id: courseId } });
  const quiz = await prisma.quiz.findFirst({
    where: { courseId },
    include: { questions: true }
  });

  if (!course || !quiz || (course.isPrivate && !isCourseAdminRole(user.role))) {
    redirect('/');
  }

  // Server-side authoritative grading and certificate generation (Bug #21 & #62 fixes)
  async function submitResult(clientAnswers: Record<string, string>) {
    "use server";

    const { getCurrentUser } = await import('@/lib/auth');
    const sessionUser = await getCurrentUser();
    if (!sessionUser) {
      throw new Error("Unauthorized: Session expired. Please log in.");
    }
    
    // Authoritative server-side answer evaluation
    let correctCount = 0;
    quiz!.questions.forEach(q => {
      if (clientAnswers[q.id] && clientAnswers[q.id] === q.correctAnswer) {
        correctCount++;
      }
    });

    const totalQuestions = quiz!.questions.length || 1;
    const score = Math.round((correctCount / totalQuestions) * 100);
    const passed = score >= quiz!.minPassScore;

    await prisma.quizResult.create({
      data: {
        userId: sessionUser.id,
        quizId: quiz!.id,
        score: score,
        passed: passed
      }
    });

    let coinsGranted = 0;
    let certCode = "";
    let certificatePending = false;

    if (passed) {
      // Award coins logic
      let coinsQuizReward = 50;
      try {
        const qSetting = await prisma.systemSetting.findUnique({ where: { key: 'COINS_QUIZ_REWARD' } });
        if (qSetting) coinsQuizReward = parseInt(qSetting.value) || 0;
      } catch (e) {}

      coinsGranted = coinsQuizReward;
      await prisma.user.update({
        where: { id: sessionUser.id },
        data: {
          coins: { increment: coinsGranted }
        }
      });

      // Passing the quiz alone is not enough for the course certificate: every lesson must be
      // completed too. Whichever finishes last (quiz or last lesson) issues it.
      const { hasCompletedAllEpisodes, issueCourseCertificate } = await import('@/lib/course-completion');
      if (await hasCompletedAllEpisodes(sessionUser.id, courseId)) {
        certCode = (await issueCourseCertificate(sessionUser, courseId)).code;
      } else {
        certificatePending = true;
      }
    }

    return { success: true, score, passed, coins: coinsGranted, certificate: certCode, certificatePending };
  }

  // Redact correct answers before sending quiz questions to the client browser (Bug #21 fix)
  const sanitizedQuestions = quiz.questions.map(q => ({
    id: q.id,
    text: q.text,
    options: q.options
  }));

  return (
    <main style={{ minHeight: '100vh', background: '#000', color: '#fff' }}>
      <NavBar />
      
      <div style={{ maxWidth: '800px', margin: '0 auto', padding: 'clamp(96px, 12vw, 160px) 20px 60px 20px' }}>
         <div style={{ marginBottom: '40px', textAlign: 'center' }}>
            <span style={{ color: 'var(--primary)', fontSize: '0.9rem', fontWeight: 'bold', letterSpacing: '2px', textTransform: 'uppercase' }}>FINAL EVALUATION</span>
            <h1 style={{ fontSize: '2.5rem', fontWeight: 900, marginTop: '10px' }}>{course.title}</h1>
            <p style={{ color: '#888', marginTop: '10px' }}>Demonstrate your mastery to unlock dynamic artifacts and wallet elevations.</p>
         </div>

         <QuizEngine 
           quizId={quiz.id}
           courseId={course.id}
           title={course.title}
           questions={sanitizedQuestions}
           minPassScore={quiz.minPassScore}
           userId={user.id}
           submitResultAction={submitResult}
         />
      </div>
    </main>
  );
}
