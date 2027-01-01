const path = require('path');
require(path.join(__dirname, '..', 'node_modules', 'dotenv')).config({
  path: path.join(__dirname, '..', '.env'),
});
const XLSX = require(path.join(__dirname, '..', '..', '..', 'node_modules', 'xlsx'));
const { PrismaClient } = require(path.join(__dirname, '..', '..', '..', 'node_modules', '@prisma', 'client'));

const prisma = new PrismaClient();

function toTitleCase(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

async function main() {
  const excelPath = path.join(__dirname, '..', '..', '..', 'MBA_students.xlsx');
  const wb = XLSX.readFile(excelPath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  const students = [];
  for (const row of rawRows) {
    const enrollment = String(row[2] || '').trim().toUpperCase();
    if (!enrollment || !/^25MBA\d+$/i.test(enrollment)) continue;
    const first = toTitleCase(row[3]);
    const last = toTitleCase(row[4]);
    const fullName = [first, last].filter(Boolean).join(' ').trim() || `Student ${enrollment}`;
    const email = `${enrollment.toLowerCase()}@charusat.edu.in`;
    students.push({ enrollmentNumber: enrollment, name: fullName, email });
  }

  console.log(`Parsed ${students.length} MBA students from MBA_students.xlsx`);

  // Upsert Institute -> Department -> Program
  const institute = await prisma.institute.upsert({
    where: { code: 'IIIM' },
    update: {},
    create: {
      code: 'IIIM',
      name: 'Indukaka Ipcowala Institute of Management',
    },
  });

  const department = await prisma.department.upsert({
    where: { instituteId_code: { instituteId: institute.id, code: 'MBA' } },
    update: {},
    create: {
      instituteId: institute.id,
      code: 'MBA',
      name: 'Master of Business Administration',
    },
  });

  const program = await prisma.program.upsert({
    where: { departmentId_code: { departmentId: department.id, code: 'MBA' } },
    update: {},
    create: {
      departmentId: department.id,
      code: 'MBA',
      name: 'Master of Business Administration',
    },
  });

  let created = 0;
  let updated = 0;
  for (const s of students) {
    const existing = await prisma.authorizedStudent.findUnique({
      where: { enrollmentNumber: s.enrollmentNumber },
    });
    if (existing) {
      await prisma.authorizedStudent.update({
        where: { id: existing.id },
        data: {
          name: s.name,
          email: s.email,
          institute: 'IIIM',
          department: 'Master of Business Administration',
          programId: program.id,
          programName: 'Master of Business Administration',
          semester: 1,
          division: 'MBA Div 1',
          graduationYear: 2027,
        },
      });
      updated++;
    } else {
      await prisma.authorizedStudent.create({
        data: {
          enrollmentNumber: s.enrollmentNumber,
          name: s.name,
          email: s.email,
          institute: 'IIIM',
          department: 'Master of Business Administration',
          programId: program.id,
          programName: 'Master of Business Administration',
          semester: 1,
          division: 'MBA Div 1',
          graduationYear: 2027,
          activated: false,
        },
      });
      created++;
    }
  }

  console.log(`Done! Created: ${created}, Updated: ${updated}, Total MBA in DB: ${await prisma.authorizedStudent.count({ where: { institute: 'IIIM' } })}`);
}

main()
  .catch((err) => {
    console.error('Import failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
