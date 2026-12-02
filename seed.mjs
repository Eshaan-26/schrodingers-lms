export const courses = [
  {
    id: 1, title: 'Monitoring & Evaluation Fundamentals', category: 'Programme Management', trainer: 'Dr. Meera Nair', theme: 'rust', duration: '2h 30m',
    description: 'Build a practical foundation in results frameworks, indicators, and evidence-based reporting.',
    lessons: [
      ['From activities to outcomes', 'A results chain connects resources and activities to outputs, outcomes, and long-term impact. Begin by writing the outcome you expect, then work backward to determine the outputs and activities that could contribute to it.\n\nPractice: Choose a training initiative and write a result at each level. Test whether each step follows logically from the one before it.'],
      ['Choosing useful indicators', 'A good indicator identifies what will change, who or what will be measured, and when data will be collected. Pair each indicator with a baseline, target, source, and owner.\n\nPractice: Turn “better participation” into an indicator that a colleague could measure consistently.'],
      ['Reporting from evidence', 'Organize a report around decisions. Explain what changed, cite the evidence, and call out data limitations. Separate observed results from your interpretation of why they occurred.']
    ]
  },
  {
    id: 2, title: 'Data Literacy for Teams', category: 'Digital Skills', trainer: 'Arjun Rao', theme: 'sage', duration: '1h 45m',
    description: 'Read charts with confidence and turn everyday data into better team decisions.',
    lessons: [
      ['Ask a question first', 'Start with the decision you need to make. State the question in terms of a group, a measure, and a time period. Decide which evidence would change your mind.'],
      ['Check the denominator', 'A count tells you how many observations occurred. A rate tells you how common an observation was within a defined group. Always check the denominator before comparing groups.'],
      ['Choose the right chart', 'Use a bar chart for comparisons and a line chart for trends. Label units and describe what the data represents. Check that your scale presents differences honestly.']
    ]
  },
  {
    id: 3, title: 'Facilitation Essentials', category: 'Leadership', trainer: 'Dr. Meera Nair', theme: 'gold', duration: '2h',
    description: 'Plan purposeful sessions and make it easier for every participant to contribute.',
    lessons: [
      ['Design the session', 'Define an observable outcome before creating the agenda. Choose a short activity that lets participants practice the desired skill. Reserve time for questions and reflection.'],
      ['Invite participation', 'Provide multiple ways to contribute. Try quiet writing before discussion, then ask each group to share one idea. Leave enough time for participants to think.'],
      ['Close with commitments', 'Ask each participant to name one action they will take. Record the action and its owner, and agree on when you will check progress.']
    ]
  }
];

export const questionnaires = [
  {
    course: 1, title: 'Monitoring & Evaluation | Knowledge Check', deadline: '2027-12-18T18:00:00Z',
    questions: [
      { prompt: 'Which item represents an outcome?', options: ['Funds allocated', 'Workshops delivered', 'Participants apply new skills at work', 'Slides distributed'], correct: 2 },
      { prompt: 'What is a baseline?', options: ['A starting measurement', 'A final report', 'The desired target', 'The survey invitation'], correct: 0 },
      { prompt: 'Which detail makes an indicator easier to measure consistently?', options: ['A broad topic', 'A defined data source', 'A longer title', 'An extra chart'], correct: 1 }
    ]
  },
  {
    course: 2, title: 'Data Literacy | Knowledge Check', deadline: '2027-12-22T18:00:00Z',
    questions: [
      { prompt: 'What chart is usually appropriate for change over time?', options: ['Line chart', 'Pie chart', 'Treemap', 'Word cloud'], correct: 0 },
      { prompt: 'What should you check before comparing rates?', options: ['The colour palette', 'The denominator', 'The font size', 'The number of slides'], correct: 1 }
    ]
  },
  {
    course: 3, title: 'Facilitation | Knowledge Check', deadline: '2027-12-24T18:00:00Z',
    questions: [
      { prompt: 'What should you define before creating an agenda?', options: ['The slide theme', 'An observable outcome', 'The room layout', 'A closing quote'], correct: 1 },
      { prompt: 'What can help more participants contribute?', options: ['Quiet writing time', 'Removing breaks', 'Only taking verbal responses', 'Asking everyone to respond immediately'], correct: 0 }
    ]
  }
];

export const demoPeople = [
  ['Aditi Sharma', 'aditi@example.test', 'Trainee', { qualifications: 'BA, Public Administration', experience: 'Programme Associate', interests: 'Monitoring & evaluation, Digital skills', skills: 'Reporting, Project coordination', certificates: '' }],
  ['Dr. Meera Nair', 'meera@example.test', 'Trainer', { qualifications: 'PhD, Education', experience: 'Learning and development lead', interests: 'Adult learning, Coaching', skills: 'Programme Management, Leadership, Facilitation, Monitoring & evaluation', certificates: 'Certified Professional Facilitator' }],
  ['Arjun Rao', 'arjun@example.test', 'Trainer', { qualifications: 'MSc, Statistics', experience: 'Data literacy facilitator', interests: 'Data visualisation', skills: 'Digital Skills, Data Literacy, Statistics', certificates: '' }],
  ['Kavya Menon', 'admin@example.test', 'Admin', { experience: 'Learning operations administrator' }],
  ['Rohan Verma', 'rohan@example.test', 'Trainee', { interests: 'Leadership' }, 'Pending']
];
