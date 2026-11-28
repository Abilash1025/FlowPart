import { parseQuickAdd } from './quick-add.util';

// Wednesday 2 December 2026
const WED = new Date(2026, 11, 2, 9, 30);

describe('Quick add: turning a sentence into a task', () => {
  describe('dates in plain words', () => {
    const cases: [string, string][] = [
      ['today', '2026-12-02'],
      ['tomorrow', '2026-12-03'],
      ['tmrw', '2026-12-03'],
      ['in 3 days', '2026-12-05'],
      ['in 2 weeks', '2026-12-16'],
      ['in 1 month', '2027-01-02'],
      ['next week', '2026-12-07'],
      ['next month', '2027-01-02'],
      ['friday', '2026-12-04'],
      ['fri', '2026-12-04'],
      ['monday', '2026-12-07'],
      ['wednesday', '2026-12-09'],
      ['this friday', '2026-12-04'],
      ['next friday', '2026-12-11'],
      ['next monday', '2026-12-07'],
      ['sunday', '2026-12-06'],
      ['5 dec', '2026-12-05'],
      ['dec 5', '2026-12-05'],
      ['5th december', '2026-12-05'],
      ['24 Dec', '2026-12-24'],
      ['1 dec', '2027-12-01'],
      ['2026-12-24', '2026-12-24'],
    ];
    for (const [phrase, expected] of cases) {
      it(`"Task ${phrase}" is due ${expected}`, () => {
        const r = parseQuickAdd(`Task ${phrase}`, WED);
        expect(r.dueDate).toBe(expected);
        expect(r.name).toBe('Task');
      });
    }

    it('understands words like by, on and due in front of a date', () => {
      expect(parseQuickAdd('Buy milk by friday', WED)).toEqual(jasmine.objectContaining({ name: 'Buy milk', dueDate: '2026-12-04' }));
      expect(parseQuickAdd('Call mum on sunday', WED)).toEqual(jasmine.objectContaining({ name: 'Call mum', dueDate: '2026-12-06' }));
      expect(parseQuickAdd('Report due tomorrow', WED)).toEqual(jasmine.objectContaining({ name: 'Report', dueDate: '2026-12-03' }));
    });

    it('treats the same weekday as next week, never as today', () => {
      expect(parseQuickAdd('Gym wednesday', WED).dueDate).toBe('2026-12-09');
    });

    it('keeps the date open when the text has none', () => {
      expect(parseQuickAdd('Read a book', WED).dueDate).toBeNull();
    });

    it('rolls a past calendar date into next year', () => {
      expect(parseQuickAdd('Renew 1 jan', WED).dueDate).toBe('2027-01-01');
    });

    it('ignores impossible dates instead of crashing', () => {
      const r = parseQuickAdd('Party 31 feb', WED);
      expect(r.dueDate).toBeNull();
    });

    it('ignores the time of day when working out the date', () => {
      expect(parseQuickAdd('Task tomorrow', new Date(2026, 11, 2, 23, 59)).dueDate).toBe('2026-12-03');
      expect(parseQuickAdd('Task tomorrow', new Date(2026, 11, 2, 0, 1)).dueDate).toBe('2026-12-03');
    });
  });

  describe('words that look like dates but are not', () => {
    it('does not treat "market" as the month March', () => {
      const r = parseQuickAdd('Read 3 market reports', WED);
      expect(r.dueDate).toBeNull();
      expect(r.name).toBe('Read 3 market reports');
    });

    it('does not treat SAT as Saturday', () => {
      const r = parseQuickAdd('Practice SAT questions', WED);
      expect(r.dueDate).toBeNull();
      expect(r.name).toBe('Practice SAT questions');
    });

    it('does not treat "sun cream" as Sunday', () => {
      expect(parseQuickAdd('Buy sun cream', WED).dueDate).toBeNull();
    });

    it('does not treat words that merely contain a weekday as dates', () => {
      expect(parseQuickAdd('Order thursdayshirt', WED).dueDate).toBeNull();
    });

    it('does not treat a trailing exclamation mark as a priority', () => {
      const r = parseQuickAdd('Finish the report!', WED);
      expect(r.priority).toBeNull();
      expect(r.name).toBe('Finish the report!');
    });

    it('leaves times such as "5 pm" alone', () => {
      expect(parseQuickAdd('Meeting at 5 pm', WED).name).toBe('Meeting at 5 pm');
    });
  });

  describe('priority', () => {
    const cases: [string, string | null][] = [
      ['!low', 'low'],
      ['!medium', 'medium'],
      ['!med', 'medium'],
      ['!high', 'high'],
      ['!!', 'high'],
      ['!!!', 'critical'],
      ['!critical', 'critical'],
      ['!urgent', 'critical'],
      ['!HIGH', 'high'],
    ];
    for (const [token, expected] of cases) {
      it(`${token} means ${expected}`, () => {
        const r = parseQuickAdd(`Task ${token}`, WED);
        expect(r.priority).toBe(expected as never);
        expect(r.name).toBe('Task');
      });
    }

    it('leaves priority empty when not given', () => {
      expect(parseQuickAdd('Task', WED).priority).toBeNull();
    });
  });

  describe('tags', () => {
    it('collects tags in lower case without duplicates', () => {
      const r = parseQuickAdd('Lab report #Biology #lab #BIOLOGY', WED);
      expect(r.tags).toEqual(['biology', 'lab']);
      expect(r.name).toBe('Lab report');
    });

    it('supports accents and dashes in tags', () => {
      expect(parseQuickAdd('Essay #étude #group-work', WED).tags).toEqual(['étude', 'group-work']);
    });

    it('does not treat a # inside a word as a tag', () => {
      const r = parseQuickAdd('Learn C# basics', WED);
      expect(r.tags).toEqual([]);
      expect(r.name).toBe('Learn C# basics');
    });
  });

  describe('repeating tasks', () => {
    it('daily and every day', () => {
      expect(parseQuickAdd('Stretch daily', WED).recurrence).toBe('daily');
      expect(parseQuickAdd('Stretch every day', WED).recurrence).toBe('daily');
    });

    it('weekdays', () => {
      expect(parseQuickAdd('Standup every weekday', WED).recurrence).toBe('weekdays');
    });

    it('weekly and monthly', () => {
      expect(parseQuickAdd('Review weekly', WED).recurrence).toBe('weekly');
      expect(parseQuickAdd('Pay rent monthly', WED).recurrence).toBe('monthly');
      expect(parseQuickAdd('Pay rent every month', WED).recurrence).toBe('monthly');
    });

    it('"every monday" repeats weekly and starts on the next Monday', () => {
      const r = parseQuickAdd('Team sync every monday', WED);
      expect(r.recurrence).toBe('weekly');
      expect(r.dueDate).toBe('2026-12-07');
      expect(r.name).toBe('Team sync');
    });

    it('an explicit date wins over the weekday inside a repeat', () => {
      const r = parseQuickAdd('Team sync every monday starting 10 dec', WED);
      expect(r.recurrence).toBe('weekly');
      expect(r.dueDate).toBe('2026-12-10');
    });

    it('does not repeat by default', () => {
      expect(parseQuickAdd('One off', WED).recurrence).toBe('none');
    });
  });

  describe('everything together', () => {
    it('Physics assignment friday !high #course', () => {
      expect(parseQuickAdd('Physics assignment friday !high #course', WED)).toEqual({
        name: 'Physics assignment',
        dueDate: '2026-12-04',
        priority: 'high',
        tags: ['course'],
        recurrence: 'none',
      });
    });

    it('works in any order', () => {
      const r = parseQuickAdd('#work !! tomorrow Send invoice', WED);
      expect(r.name).toBe('Send invoice');
      expect(r.dueDate).toBe('2026-12-03');
      expect(r.priority).toBe('high');
      expect(r.tags).toEqual(['work']);
    });

    it('is not case sensitive and handles extra spaces', () => {
      const r = parseQuickAdd('   Pay   RENT   TOMORROW   ', WED);
      expect(r.name).toBe('Pay RENT');
      expect(r.dueDate).toBe('2026-12-03');
    });

    it('keeps the original text as the name when only a date is typed', () => {
      const r = parseQuickAdd('tomorrow', WED);
      expect(r.name).toBe('tomorrow');
      expect(r.dueDate).toBe('2026-12-03');
    });

    it('returns an empty name for empty input', () => {
      expect(parseQuickAdd('   ', WED).name).toBe('');
    });

    it('keeps punctuation inside the title', () => {
      expect(parseQuickAdd('Email Dr. Smith, re: results friday', WED).name).toBe('Email Dr. Smith, re: results');
    });

    it('handles very long text', () => {
      const long = 'word '.repeat(200);
      expect(parseQuickAdd(`${long} friday`, WED).dueDate).toBe('2026-12-04');
    });
  });
});
