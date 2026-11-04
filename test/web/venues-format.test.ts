import { describe, expect, it } from 'vitest';
import { feedUrl } from '../../src/web/venues/api';
import { editionDates, entriesOf, explainEntries, originalWhen, remaining, urgency } from '../../src/web/venues/format';
import { entry } from './helpers';

describe('remaining / urgency', () => {
  it('describes the days left', () => {
    expect([-3, 0, 1, 2, 59, 60, 95].map(remaining)).toEqual(['終了', '今日', '明日', 'あと 2 日', 'あと 59 日', 'あと約 2 か月', 'あと約 3 か月']);
    expect([0, 14, 15, 60, 61].map(urgency)).toEqual(['soon', 'soon', 'near', 'near', 'far']);
  });
});

describe('originalWhen / editionDates', () => {
  it('keeps the notation of the conference site', () => {
    expect(originalWhen({ dueLocal: '2026-05-15 23:59', timezone: 'AoE' })).toBe('2026-05-15 23:59 AoE');
    expect(originalWhen({ dueLocal: '2026-05-15', timezone: 'UTC+9' })).toBe('2026-05-15 (終日) UTC+9');
  });
  it('shortens a range', () => {
    expect(editionDates({ startDate: '2026-10-12', endDate: '2026-10-16', dateText: 'x' })).toBe('2026/10/12 〜 16');
    expect(editionDates({ startDate: '2026-06-30', endDate: '2026-07-02', dateText: '' })).toBe('2026/6/30 〜 7/2');
    expect(editionDates({ startDate: '2026-12-30', endDate: '2027-01-02', dateText: '' })).toBe('2026/12/30 〜 2027/1/2');
    expect(editionDates({ startDate: '2026-05-05', endDate: '2026-05-05', dateText: '' })).toBe('2026/5/5');
    expect(editionDates({ startDate: '', endDate: '', dateText: 'Fall 2026' })).toBe('Fall 2026');
  });
});

describe('entriesOf', () => {
  const es = [
    entry({ id: 1, conference: 'IMC' }), entry({ id: 2, conference: 'ACM IMC 2024' }), entry({ id: 3, conference: 'ACM Internet Measurement Conference' }),
    entry({ id: 4, conference: 'IMCOM' }), entry({ id: 5, journal: 'IEEE/ACM Transactions on Networking' }), entry({ id: 6 }),
  ];
  it('matches the acronym as a word, and the full name', () => {
    expect(entriesOf({ acronym: 'IMC', name: 'ACM Internet Measurement Conference' }, es).map((e) => e.id)).toEqual([1, 2, 3]);
    expect(entriesOf({ acronym: 'ToN', name: 'IEEE/ACM Transactions on Networking' }, es).map((e) => e.id)).toEqual([5]);
  });
  it('does not match inside a longer word, also when only the acronym is known', () => {
    const list = [entry({ id: 1, conference: 'ASPLOS' }), entry({ id: 2, conference: 'IEEE SP 2024' }), entry({ id: 3, conference: 'IMCOM' })];
    expect(entriesOf({ acronym: 'SP', name: 'SP' }, list).map((e) => e.id)).toEqual([2]);
    expect(entriesOf({ acronym: 'IMC', name: 'IMC' }, list)).toEqual([]);
  });
  it('counts the same papers as the suggestions do', () => {
    const list = [
      entry({ id: 1, conference: 'Sigcomm 2021' }), entry({ id: 2, conference: 'ACM Symposium on Cloud Computing' }), entry({ id: 3, conference: 'IEEE CLOUD 2022' }),
      entry({ id: 4, journal: 'Up to date networking' }), entry({ id: 5, conference: 'DATE 2020' }), entry({ id: 6, kind: 'rfc', conference: 'SIGCOMM' }),
      entry({ id: 7, journal: 'CoRR' }),
    ];
    expect(entriesOf({ acronym: 'SIGCOMM', name: 'ACM SIGCOMM Conference' }, list).map((e) => e.id)).toEqual([1]);
    expect(entriesOf({ acronym: 'CLOUD', name: 'IEEE International Conference on Cloud Computing' }, list).map((e) => e.id)).toEqual([3]);
    expect(entriesOf({ acronym: 'DATE', name: 'Design, Automation and Test in Europe' }, list).map((e) => e.id)).toEqual([5]);
    expect(entriesOf({ acronym: 'CoRR', name: 'Computing Research Repository' }, list)).toEqual([]);
  });
  it('reads the ways a venue is written in a bibliography', () => {
    const ids = (v: { acronym: string; name: string }, texts: string[]) =>
      entriesOf(v, texts.map((conference, i) => entry({ id: i + 1, conference }))).map((e) => e.id);
    expect(ids({ acronym: 'INFOCOM', name: 'IEEE International Conference on Computer Communications' }, [
      'IEEE Infocom 2020 - IEEE Conference on Computer Communications', 'IEEE INFOCOM', 'Infocom', 'Infocommunications Journal',
    ])).toEqual([1, 2, 3]);
    expect(ids({ acronym: 'IMC', name: 'ACM Internet Measurement Conference' }, [
      'Proceedings of the 2023 ACM on Internet Measurement Conference', 'Proceedings of the Internet Measurement Conference', 'Proc. ACM IMC', 'imc',
    ])).toEqual([1, 2, 3]);
    expect(ids({ acronym: 'SIGCOMM', name: 'ACM SIGCOMM Conference' }, ['Proc. ACM SIGCOMM', 'Sigcomm', 'ACM SIGCOMM Computer Communication Review'])).toEqual([1, 2, 3]);
    expect(ids({ acronym: 'Networking', name: 'IFIP Networking Conference' }, [
      'IFIP Networking 2023', 'Proceedings of the ACM on Networking', 'IEEE/ACM Transactions on Networking', 'Networking',
    ])).toEqual([1, 4]);
    expect(ids({ acronym: 'USENIX Security', name: 'USENIX Security Symposium' }, ['31st USENIX Security Symposium', 'USENIX Security 2022', 'USENIX ATC'])).toEqual([1, 2]);
    expect(ids({ acronym: '', name: 'Nature' }, ['Nature', 'Nature Communications', 'Nature 2021'])).toEqual([1, 3]);
    expect(ids({ acronym: 'NeurIPS', name: 'Conference on Neural Information Processing Systems' }, ['NeurIPS 2023', 'Advances in Neural Information Processing Systems', 'neurips'])).toEqual([1, 3]);
  });
  it('does not take a conference for another one with a similar name', () => {
    const none = (v: { acronym: string; name: string }, conference: string) => expect(entriesOf(v, [entry({ id: 1, conference })]), conference).toEqual([]);
    none({ acronym: 'USENIX Security', name: 'USENIX Security Symposium' }, 'Network and Distributed System Security Symposium');
    none({ acronym: 'S&P', name: 'IEEE Symposium on Security and Privacy' }, '2022 IEEE 7th European Symposium on Security and Privacy (EuroS&P)');
    none({ acronym: 'CCS', name: 'ACM Conference on Computer and Communications Security' }, 'Proceedings of the 2021 ACM Asia Conference on Computer and Communications Security');
    none({ acronym: 'AAAI', name: 'AAAI Conference on Artificial Intelligence' }, 'Proceedings of the Thirty-First International Joint Conference on Artificial Intelligence, IJCAI-22');
    none({ acronym: 'INFOCOM', name: 'IEEE International Conference on Computer Communications' }, '2020 29th International Conference on Computer Communications and Networks (ICCCN)');
  });
  it('does not match on a one-letter acronym or on nothing', () => {
    expect(entriesOf({ acronym: 'A', name: '' }, [entry({ id: 1, conference: 'A B C' })])).toEqual([]);
    expect(entriesOf({ acronym: '', name: '' }, es)).toEqual([]);
  });
});

describe('explainEntries', () => {
  it('says why each paper was counted', () => {
    const list = [
      entry({ id: 1, conference: 'Proceedings of the 2023 ACM on Internet Measurement Conference' }), entry({ id: 2, conference: 'Proc. ACM IMC 2023' }),
      entry({ id: 3, conference: 'IMCOM' }),
    ];
    expect(explainEntries({ acronym: 'IMC', name: 'ACM Internet Measurement Conference' }, list).map((m) => [m.entry.id, m.reason])).toEqual([
      [1, '正式名「ACM Internet Measurement Conference」を含む'], [2, '略称「IMC」を語として含む'],
    ]);
    expect(explainEntries({ acronym: '', name: 'Nature' }, [entry({ id: 1, journal: 'Nature' })])[0]).toMatchObject({ reason: '正式名「Nature」と同じ', text: 'Nature' });
  });
});

describe('explainEntries with aliases and manual links', () => {
  it('uses aliases and the papers added or removed by hand', () => {
    const list = [entry({ id: 1, journal: 'Trans. Netw.' }), entry({ id: 2, conference: 'ACM IMC' }), entry({ id: 3, conference: 'Something else' })];
    const v = { acronym: 'IMC', name: 'ACM Internet Measurement Conference', aliases: ['Trans. Netw.'], includeEntries: [3], excludeEntries: [2] };
    expect(explainEntries(v, list).map((m) => [m.entry.id, m.reason, m.manual])).toEqual([
      [1, '別名「Trans. Netw.」を含む', false], [3, '手で追加した', true],
    ]);
  });
});

describe('feedUrl', () => {
  it('builds the address to paste into a calendar', () => {
    expect(feedUrl('https://d.example', 'a'.repeat(48), true)).toBe(`https://d.example/cal/${'a'.repeat(48)}.ics`);
    expect(feedUrl('https://d.example', 'abc', false)).toBe('https://d.example/cal/abc.ics?estimated=0');
  });
});
