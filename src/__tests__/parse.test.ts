import { describe, expect, it } from 'vitest'
import { linesFromItems, linesFromPlainText, type TextLine } from '../pdf/lines'
import { linesToText, parseQuestions } from '../pdf/parse'

const texts = (input: string) => parseQuestions(linesFromPlainText(input)).questions.map((q) => q.text)

describe('parseQuestions', () => {
  it('splits numbered questions and joins wrapped lines', () => {
    const result = parseQuestions(
      linesFromPlainText(`Week 12 discussion guide
Read the passage before we meet.

1. What stood out to you in this week's
reading, and why?
2) How might this apply to
your work?
Q3: What would you ask the author?`),
    )
    expect(result.strategy).toBe('numbered')
    expect(result.questions.map((q) => q.text)).toEqual([
      "What stood out to you in this week's reading, and why?",
      'How might this apply to your work?',
      'What would you ask the author?',
    ])
  })

  it('assigns section headings to the questions that follow them', () => {
    const result = parseQuestions(
      linesFromPlainText(`OPENING

1. How was your week?

Going deeper:
2. What surprised you?
3. What challenged you?`),
    )
    expect(result.questions.map((q) => [q.section, q.text])).toEqual([
      ['Opening', 'How was your week?'],
      ['Going deeper', 'What surprised you?'],
      ['Going deeper', 'What challenged you?'],
    ])
  })

  it('keeps lettered sub-questions with their parent', () => {
    expect(texts(`1. Consider the story.
a) Who is the main character?
b) What do they want?
2. Anything else?`)).toEqual(['Consider the story.\na) Who is the main character?\nb) What do they want?', 'Anything else?'])
  })

  it('stops a question at a paragraph of prose after it', () => {
    expect(texts(`1. What happened?

This paragraph is commentary, not part of the question.
2. What next?`)).toEqual(['What happened?', 'What next?'])
  })

  it('joins a number on its own line with the text after it', () => {
    expect(texts(`1.
Why now?
2.
Why here?`)).toEqual(['Why now?', 'Why here?'])
  })

  it('does not treat decimals as question numbers', () => {
    expect(texts(`3.5 million people read it.
Is that a lot?`)).toEqual(['3.5 million people read it. Is that a lot?'])
  })

  it('falls back to question marks when nothing is numbered', () => {
    const result = parseQuestions(
      linesFromPlainText(`Some introduction that is not a question.

What did you notice? Why does it matter?

A closing thought.`),
    )
    expect(result.strategy).toBe('question-marks')
    expect(result.questions.map((q) => q.text)).toEqual(['What did you notice? Why does it matter?'])
  })

  it('treats bullet lists as questions', () => {
    expect(texts(`• Share a highlight from your week
• Share a low point
• What do you hope for next week?`)).toEqual([
      'Share a highlight from your week',
      'Share a low point',
      'What do you hope for next week?',
    ])
  })

  it('falls back to paragraphs when it finds no questions', () => {
    const result = parseQuestions(linesFromPlainText('Reflect on the reading.\n\nDiscuss with a partner.'))
    expect(result.strategy).toBe('paragraphs')
    expect(result.questions).toHaveLength(2)
  })

  it('drops page numbers and running headers', () => {
    const lines: TextLine[] = []
    for (let page = 1; page <= 4; page++) {
      lines.push({ text: 'Study Guide — Winter', page, fontSize: 9, gapBefore: 99 })
      lines.push({ text: `${page}. Question on page ${page}?`, page, fontSize: 12, gapBefore: 2 })
      lines.push({ text: `Page ${page} of 4`, page, fontSize: 9, gapBefore: 3 })
    }
    expect(parseQuestions(lines).questions.map((q) => [q.text, q.page])).toEqual([
      ['Question on page 1?', 1],
      ['Question on page 2?', 2],
      ['Question on page 3?', 3],
      ['Question on page 4?', 4],
    ])
  })

  it('uses larger type as a section heading', () => {
    const lines: TextLine[] = [
      { text: 'Part One', page: 1, fontSize: 18, gapBefore: 99 },
      { text: '1. First?', page: 1, fontSize: 12, gapBefore: 1.5 },
      { text: '2. Second?', page: 1, fontSize: 12, gapBefore: 1.2 },
    ]
    expect(parseQuestions(lines).questions.map((q) => q.section)).toEqual(['Part One', 'Part One'])
  })

  it('removes duplicates', () => {
    expect(texts('1. Same?\n2. Same?\n3. Different?')).toEqual(['Same?', 'Different?'])
  })
})

describe('linesFromItems', () => {
  const item = (str: string, x: number, y: number, size = 12) => ({
    str,
    transform: [size, 0, 0, size, x, y],
    width: str.length * size * 0.5,
    height: size,
  })

  it('groups runs into lines in reading order', () => {
    const lines = linesFromItems([item('world', 84, 700), item('Hello', 50, 700.5), item('Next line', 50, 685)], 1)
    expect(lines.map((l) => l.text)).toEqual(['Hello world', 'Next line'])
    expect(lines[1].gapBefore).toBeCloseTo(15.5 / 12)
  })

  it('renders lines back to readable text', () => {
    const text = linesToText([
      { text: 'One', page: 1, fontSize: 12, gapBefore: 99 },
      { text: 'Two', page: 2, fontSize: 12, gapBefore: 99 },
    ])
    expect(text).toBe('— Page 1 —\nOne\n\n— Page 2 —\nTwo')
  })
})

describe('layouts seen in real discussion guides', () => {
  it('treats an icon-font glyph before each prompt as a bullet', () => {
    const lines: TextLine[] = [
      { text: 'GUIDE TITLE', page: 1, fontSize: 40, gapBefore: 99 },
      { text: 'An introduction paragraph that explains the exercise.', page: 1, fontSize: 10, gapBefore: 3 },
      { text: 'FIRST STEP', page: 1, fontSize: 25, gapBefore: 2 },
      { text: 'Ė Which part stood out to you? Write it below.', page: 1, fontSize: 10, gapBefore: 2.3 },
      { text: 'PAUSE', page: 1, fontSize: 25, gapBefore: 2.4 },
      { text: 'Ė Take a moment to sit quietly. Then read the passage', page: 1, fontSize: 10, gapBefore: 2.3 },
      { text: 'aloud, slowly.', page: 1, fontSize: 10, gapBefore: 1.4 },
    ]
    const result = parseQuestions(lines)
    expect(result.questions.map((q) => [q.section, q.text])).toEqual([
      ['First Step', 'Which part stood out to you? Write it below.'],
      ['Pause', 'Take a moment to sit quietly. Then read the passage aloud, slowly.'],
    ])
  })

  it('keeps bulleted follow-ups with their numbered question', () => {
    expect(texts(`01. What is one change you need to make?

• What would it cost you?

• What makes it hard?

02. Who will help you?`)).toEqual(['What is one change you need to make?\n• What would it cost you?\n• What makes it hard?', 'Who will help you?'])
  })

  it('does not join a bare number with a heading that follows it', () => {
    expect(texts(`Answer these for each area:
01. First?
02. Second?

Area one

01.

02.`)).toEqual(['First?', 'Second?'])
  })

  it('repairs words split at a ligature', () => {
    expect(texts('1. What is the benef it of this f rom your point of view, if it helps?')).toEqual([
      'What is the benefit of this from your point of view, if it helps?',
    ])
  })

  it('title-cases all-caps headings but keeps short acronyms', () => {
    const lines: TextLine[] = [
      { text: 'WEEKLY PD GROUP CHECK-IN', page: 1, fontSize: 30, gapBefore: 99 },
      { text: '1. How did the week go?', page: 1, fontSize: 10, gapBefore: 3 },
      { text: '2. What is next?', page: 1, fontSize: 10, gapBefore: 3 },
    ]
    expect(parseQuestions(lines).questions[0].section).toBe('Weekly PD Group Check-In')
  })
})

describe('numbering variants and word repair', () => {
  it('recognises (1) and "1 -" numbering', () => {
    expect(texts('(1) What happened?\n(2) Why?')).toEqual(['What happened?', 'Why?'])
    expect(texts('1 - What happened?\n2 - Why?')).toEqual(['What happened?', 'Why?'])
  })

  it('keeps the same question when it appears under different sections', () => {
    expect(
      parseQuestions(linesFromPlainText('Week One\n\n1. Any prayer requests?\n\nWeek Two\n\n2. Any prayer requests?')).questions.map(
        (q) => q.section,
      ),
    ).toEqual(['Week One', 'Week Two'])
  })

  it('leaves ordinary words ending in f alone when the text has no broken ligatures', () => {
    expect(texts('1. Did relief in the kickoff rules help Jeff right away?\n2. Next?')[0]).toBe(
      'Did relief in the kickoff rules help Jeff right away?',
    )
  })

  it('splits long paragraphs into question sentences', () => {
    const long = `${'Background sentence that sets the scene. '.repeat(10)}What do you think? Another statement here.`
    expect(texts(long)).toEqual(['What do you think?'])
  })
})
