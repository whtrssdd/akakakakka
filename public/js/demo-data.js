export const demoUser = {
  id: 999001,
  name: 'Ali Andriansyah (Demo)',
  username: 'mahasiswa.demo'
};

export function createDemoData() {
  const twoHoursLater = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  return {
    courses: [
      {
        id: 1529,
        name: 'Manajemen Layanan Teknologi Informasi (CBK2DAB3)',
        shortName: 'MLTI - IT4901',
        url: 'https://lms.telkomuniversity.ac.id/course/view.php?id=1529'
      }
    ],
    assignments: [
      {
        id: 9001,
        cmid: 9001,
        courseId: 1529,
        course: 'Manajemen Layanan Teknologi Informasi (CBK2DAB3)',
        title: 'Tugas Besar (Tubes) Fase 2 - Service Blueprint & Value Stream LMS',
        description: 'Kumpulkan dokumen analisis layanan As-Is, diagram swim-lane, dan draf SLA sesuai format Kertas Kerja Fase 2.',
        dueDate: twoHoursLater,
        submissionStatus: 'not_submitted',
        url: 'https://lms.telkomuniversity.ac.id/course/view.php?id=1529',
        courseUrl: 'https://lms.telkomuniversity.ac.id/course/view.php?id=1529'
      }
    ],
    quizzes: [],
    grades: [],
    errors: {}
  };
}
