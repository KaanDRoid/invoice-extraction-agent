// A fictional company. In a real product this comes from the database.
export type JobSite = { id: string, name: string, aliases: string[], open: boolean }
export type Worker = { id: string, name: string, aliases: string[] }
export type Company = { job_sites: JobSite[], workers: Worker[] }

export const company: Company = {
  job_sites: [
    { id: 'JS-01', name: 'Colosseo', aliases: ['via del colosseo'], open: true },
    { id: 'JS-02', name: 'Villa Fici', aliases: ['fici'], open: true },
    { id: 'JS-03', name: 'Gràcia', aliases: ['gran de gracia', 'obra gracia'], open: true },
    { id: 'JS-04', name: 'Navigli', aliases: [], open: false },
  ],
  workers: [
    { id: 'W-01', name: 'Paolo Verdi', aliases: [] },
    { id: 'W-02', name: 'Vittoria Neri', aliases: [] },
    { id: 'W-03', name: 'Roxana Pop', aliases: ['rox'] },
    { id: 'W-04', name: 'Marco Rossi', aliases: [] },
    { id: 'W-05', name: 'Marco Bianchi', aliases: [] },
    { id: 'W-06', name: 'Jordi Puig', aliases: [] },
    { id: 'W-07', name: 'Lucía Martín', aliases: [] },
  ],
}
