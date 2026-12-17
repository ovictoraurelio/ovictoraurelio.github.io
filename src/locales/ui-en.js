export default {
  skip: 'Skip to content',
  nav: {
    label: 'Main navigation',
    about: 'About',
    work: 'Work',
    history: 'Journey',
    projects: 'Projects',
    contact: 'Let’s talk',
    language: 'Mudar para português',
    open: 'Open menu',
    close: 'Close menu'
  },
  hero: {
    eyebrow: 'STRATEGY, TECHNOLOGY & PEOPLE',
    title: 'Where people,',
    emphasis: 'ideas and technology meet.',
    description:
      'I’m Victor, Chief of AI at Extreme Group and co-founder of Beyond Co. I connect people, strategy and artificial intelligence to build products that solve real problems.',
    explore: 'Explore my work',
    find: 'Find me here, too',
    portraitNote: 'ARTIFICIAL INTELLIGENCE, PRODUCTS & PEOPLE',
    certification: 'Certified cloud architect',
    experience: 'years building\ndigital solutions',
    leading: 'PART OF MY JOURNEY'
  },
  about: {
    title: 'Building products.',
    emphasis: 'Developing people.',
    lead: 'Leading technology means developing people, building culture and giving direction to ideas that can transform society.',
    description:
      'At Beyond Co., I built the training of our first employees, the HR function, the culture program and the architecture of our solutions. I led more than 60 people as CTO and COO. Today, I bring that experience to Extreme Group’s AI strategy.',
    more: 'A little more about me',
    tagStrategy: 'Artificial intelligence strategy',
    tagPeople: 'People leadership',
    tagTechnology: 'Software engineering'
  },
  work: {
    title: 'Ideas brought to life.',
    intro:
      'Today, leading AI strategy at Extreme Group. A journey connecting leadership, products and impact.',
    beyond: {
      role: 'Co-founder · technology and people leadership',
      description:
        'Building products, designing solution architecture, training professionals and developing the team’s culture.',
      category: 'SOFTWARE & INNOVATION'
    },
    legis: {
      role: 'Early development · strategy and support',
      description:
        'One of the original developers of the product that became a legal ERP. Today, I contribute through strategy and support for the team.',
      category: 'LEGAL INTELLIGENCE'
    },
    absens: {
      role: 'Development · automation and AI',
      description:
        'I built the automation layer and predictive model of the solution validated with Recife’s City Hall to reduce missed healthcare appointments.',
      category: 'AI & HEALTHCARE'
    },
    currentTitle: 'Extreme Group',
    currentRole: 'Chief of AI · since December 2025',
    currentDescription:
      'I lead the group’s artificial intelligence strategy, drawing on the technical experience and people development I built at Beyond Co.',
    impact: 'Absens · pilot results',
    metrics: [
      { value: '43,000+', label: 'appointment slots preserved' },
      { value: '4 days', label: 'cut from average wait times' },
      { value: '96%', label: 'predictive model accuracy' }
    ]
  },
  history: {
    title: 'A journey of building.',
    intro:
      'From the first line of code to business leadership. Each chapter brought a new way of looking at problems.',
    since: 'SINCE 2012',
    more: 'View the full journey',
    less: 'Show less',
    entries: [
      { date: 'Dec. 2025 — present', role: 'Chief of AI' },
      { date: '2018 — present', role: 'COO & Co-founder' },
      { date: '2017 — 2018', role: 'Full stack web developer' },
      { date: '2017', role: 'Full stack web developer' },
      { date: '2023 — present', role: 'Information Systems student' },
      {
        date: '2017',
        role: 'Teaching assistant in Programming and Digital Systems'
      },
      { date: '2016 — 2018', role: 'Computer Engineering student' },
      { date: '2015 — 2018', role: 'Web and Android developer' },
      {
        date: '2013 — 2015',
        role: 'Founder & CTO — apps with 4+ million downloads'
      },
      {
        date: '2014',
        role: 'Teaching assistant in Algorithms and Data Structures'
      },
      { date: '2013 — 2015', role: 'Contributor' },
      { date: '2013', role: 'Web developer' },
      { date: '2012 — 2016', role: 'Technical program in Computing' }
    ]
  },
  projects: {
    title: 'Products, experiments and impact.',
    intro:
      'From Absens to the first apps at Septo Mobile: projects that connect my journey to the problems I helped solve.',
    archive: 'PROJECTS ALONG THE WAY',
    open: 'Explore project',
    details: 'Project details',
    copyLink: 'Copy project link',
    linkCopied: 'Link copied.',
    copyFailed: 'Could not copy. Select the link below and copy it manually.',
    manualLink: 'Project link for manual copying',
    copySearchLink: 'Copy search link',
    manualSearchLink: 'Search link for manual copying',
    search: 'Search projects',
    searchHint: 'Search all eleven projects by name, topic or technology.',
    clearSearch: 'Clear search',
    results: ({ named, plural }) =>
      plural([
        'No projects found.',
        `${named('count')} project found.`,
        `${named('count')} projects found.`
      ]),
    translationMatch: 'The term appears only in the Portuguese version.',
    emptySearch: 'Try another term or clear the search.',
    more: 'View all projects',
    less: 'Show selection'
  },
  skills: {
    eyebrow: '05 / EXPERTISE',
    title: 'From vision to implementation.',
    intro: 'Experience to see the whole picture and build every part.',
    leadership: 'Strategy & leadership',
    leadershipDescription: 'Connecting people, priorities and execution.',
    cloud: 'Cloud architecture',
    cloudDescription: 'Scalable, secure and efficient solutions.',
    engineering: 'Software engineering',
    engineeringDescription: 'From the product to the infrastructure behind it.',
    automation: 'AI & automation',
    automationDescription: 'Fewer repetitive tasks. More room to create.',
    more: 'View all tools and skills',
    less: 'Show less',
    cLanguage: 'C language',
    groups: {
      'Project Management': 'Project management',
      'Automation and NCLC': 'Automation and no code / low code',
      'Cloud Service': 'Cloud services',
      Language: 'Languages',
      Framework: 'Frameworks',
      Database: 'Databases'
    }
  },
  closing: {
    eyebrow: 'THE NEXT STEP',
    title: 'Good ideas start',
    emphasis: 'with a conversation.',
    description:
      'Have a challenge, an idea or an opportunity? Let’s connect the dots.'
  },
  footer: { note: 'Strategy, people and technology.', social: 'Social links' },
  cookies: {
    note: 'We use cookies to remember your preferences. Read our privacy policy to learn how data is used.',
    dismiss: 'Dismiss cookie notice'
  },
  contact: {
    eyebrow: 'LET’S TALK',
    title: 'What’s the next challenge?',
    description:
      'Tell me about your idea, project or opportunity. I’d love to hear about it.',
    direct: 'Prefer to reach out directly?',
    meeting: 'Make time for a conversation',
    meetingDescription: 'Find a time on my calendar.',
    privacy: 'Your details will be used to reply to your message.',
    hint: 'All fields are required.',
    validation: {
      nameRequired: 'Enter your name.',
      nameTooLong: 'Use a name with up to 120 characters.',
      phoneRequired: 'Enter your phone number.',
      phoneTooLong: 'Use a phone number with up to 40 characters.',
      emailRequired: 'Enter your email.',
      emailInvalid: 'Enter a valid email.',
      emailTooLong: 'Use an email with up to 120 characters.',
      messageRequired: 'Write your message.',
      messageTooLong: 'Use a message with up to 2,000 characters.'
    }
  },
  calendar: {
    eyebrow: 'TIME FOR A GOOD CONVERSATION',
    title: 'Let’s connect the dots.',
    description:
      'Choose a meeting length, then find a time that works for you.',
    short: '30 minutes',
    long: '1 hour',
    shortDescription: 'An introduction, an idea or a quick catch-up.',
    longDescription: 'More time to explore a project or a challenge.',
    select: 'Choose a meeting length',
    loading: 'Loading available times…',
    unavailable:
      'The calendar couldn’t load here. You can open the booking page directly.',
    open: 'Open calendar',
    change: 'Change meeting length',
    note: 'Times are shown in your local time zone.',
    alternative: 'Prefer to send a message?',
    step: 'MEETING LENGTH'
  }
}
