export interface FAQItem {
  question: string;
  answer: string;
  image?: string;
}

export const FAQ_ITEMS: FAQItem[] = [
  {
    question: "What is Vyoma OTT (digitalsanskrit.com)?",
    answer:
      "World's first online platform for Sanskrit E-Learning Resources in Over The Top (OTT) format. It is a subscription-based digital learning platform that provides one-stop access to Vyoma's suite of digital learning resources including flipbooks, audiobooks, video, multimedia, and gaming resources."
  },
  {
    question: "Why should I take a subscription?",
    answer:
      "A subscription gives you unlimited access to premium, structured Sanskrit learning content, expertly curated courses, interactive practice tools, and exclusive member-only media across all your devices."
  },
  {
    question: "How do I log in to my account?",
    answer:
      "If you already had an account on our previous portal, your account has been seamlessly migrated! Click the 'Login' button at the top right of the navigation bar. Enter your email and password.",
    image: "/assets/faq-login-guide.png"
  },
  {
    question: "How do I reset / change my password?",
    answer:
      "On the Login page, click the 'Forgot Password' link. Enter your registered email address, and we will send you a secure link to reset and create a new password."
  },
  {
    question: "I'm unable to log in. What should I do?",
    answer:
      "First, ensure you are using the correct email address associated with your account. If you migrated from the old portal and your password isn't working, simply use the 'Forgot Password' option to reset it. If the issue persists, please contact our support team."
  },
  {
    question: "How can I register on the website?",
    answer:
      "Click the 'Free Register' button on the top right of the homepage. Fill in your basic details (Name, Email, Password) to instantly create your free account and start exploring."
  },
  {
    question: "Where can I find my purchased courses and audiobooks?",
    answer:
      "Once logged in, click on your Profile icon at the top right, and select 'Dashboard' or 'My Courses'. You will see a beautiful grid of all your purchased content. You can also use the 'Explore' page to browse all available courses.",
    image: "/assets/faq-dashboard-guide.png"
  },
  {
    question: "What devices can be used for accessing?",
    answer:
      "You can access the platform on any modern web browser across Desktop computers (Windows/Mac), Laptops, Tablets (iPad/Android), and all Smartphones."
  },
  {
    question: "Can I access the app on my mobile?",
    answer:
      "Absolutely! Our new OTT 2.0 platform is 100% fully responsive. You can watch videos, listen to audiobooks, and read e-books seamlessly on your smartphone's browser without needing to download a separate app."
  },
  {
    question: "Is it accessible outside India?",
    answer:
      "Yes, our platform is globally accessible. Learners from anywhere in the world can register, subscribe, and access our content 24/7."
  },
  {
    question: "How do people outside India make the payment?",
    answer:
      "International users can easily make payments using international Credit Cards, Debit Cards, or PayPal through our secure international payment gateway during checkout."
  },
  {
    question: "Do you offer refunds?",
    answer:
      "Yes. We offer a 30-Day Full Refund Guarantee for first-time Annual Subscriptions: any registered paid user may request a full refund of their subscription fees within 30 days of their first annual subscription if not satisfied with the Service. For other digital purchases, cancellations may be requested within 12 hours of purchase before accessing or downloading any content, and refunds are also considered for duplicate charges, unresolvable technical faults, or material product mismatches reported within 7 days. To request a refund, email support@vyomalabs.in with your registered email and order details; approved refunds are processed within 10 working days to your original payment method as detailed in our Shipping, Cancellation & Refund Policy."
  },
  {
    question: "How can I access the E-Books?",
    answer:
      "You can find all E-Books by navigating to the 'Media' menu at the top and clicking on 'E-books'. Once you purchase or subscribe to an E-book, it will appear in your Dashboard where you can read it directly in your browser."
  },
  {
    question: "How do I use the Practice Hub?",
    answer:
      "The Practice Hub is a new feature in OTT 2.0! You can access tools like the Grammar Analyzer and Shloka Memorizer directly from the navigation bar under the 'Practice Hub' menu. These interactive tools are designed to enhance your learning experience."
  }
];
