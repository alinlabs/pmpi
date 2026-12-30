import type {
  LetterBookId,
  LetterNumberRegisterEntry,
} from '../schemas/letter-number-register-schema';
import {
  CSV_REGISTER_SEED_TIMESTAMP,
  parseOfficialBookCsvToRegisterEntries,
} from '../../features/documents/csv-letter-register-parser';

export const DEFAULT_LETTER_NUMBER_REGISTER_CSVS: Record<LetterBookId, string> = {
  pkwt: `No;Tanggal;Keterangan;Jabatan
001;;Habibi;Sales
002;;Sevtian Maulana;Sales
003;;M Ilyas F;Sales
004;;Mikhael Obaja;Admin
005;;Budi Setiawan;Driver
006;;Sandy Yudha;Driver
007;;Widya Asmara;Sales
008;;Rinto Pranata;Sales
009;;Permana;GA Staff
010;;M Fahri R;Sales
011;;Jessy Theresia;HRGA Staff
012;;Mukhtar Khodori;Sales
013;;Bagus Maulana;Admin Gudang
014;;Aldo Andrean;Sales
015;;Yoga Respati;Sales
016;;Graziana Flora;Finance
017;;Fenti Wandari;Finance
018;;Wahyu Eksanto;Sales
019;;Gilbert Iyong I;Sales
020;;Ujang Suhendar;Driver
021;;M Roji;Staff GA
022;;Rizki Jomantri;Sales
023;;Ardhy Kusma;Driver
024;;Daniel Prasetia;Driver
025;;Albertus Rangga B;Sales
026;;Vifeldo Yulianto;Sales
027;;Jordy Jeremia Nusa;Sales
028;;Tri Nufus F;Sales
029;;Geraldy Johannes;Sales
030;;Muharam;Marketing
031;;Mikhael Obaja;Admin
032;;Suhadi Trisnojoyo;Sales
033;;Indra Maulana;Sales
034;;Kurniawan;Sales
035;;Fani Amanda;Accounting
036;;Noris Oscario P;Sales
037;;Rachman Jamil;Sales
038;;Gelmon Ferdinant;Sales
039;;Riki Agus S;Sales
040;;Supardiansyah;Sales
041;;Musa Wijaya;Sales
042;;Deysi Fahrasandi;Accounting
043;;Sobahi Nursamsi;Driver
044;;Widya Asmara;Sales
045;;Mukhtar Khodori;Sales
046;;Yoga Respaty;Sales
047;;Wahyu Eksanto;Sales
048;;Gilbert Iyong I;Sales
049;;Bagus Maulana;Admin Gudang
050;;Aldo Andrean;Sales
051;;Irendhy Alamsyah;Sales
052;;Djafar MB;Staff IT
053;;Achmad Syaihu;Staff GA
054;;Rizki Jomantri;Sales
055;;Rinto Pranata;Sales
056;;Ryan Firmansyah;Data Analys
057;;M Fahri Riziq;Marketing
058;;Daniel Prasetia;Driver
059;;Herlina;Staff Accounting
060;;Tri Nufus F;Sales
061;;Gelmon Ferdinant;Sales
062;;Riki Agus;Sales
063;;Habibi;Sales
064;;Rachman Jamil;Sales
065;;Noris Oscario;Sales
066;;Supardiansyah;Sales
067;;Sobahi Nursamsi;Driver Gudang
068;;Deysi Fahrasandi;FAT
069;;Rasnoto;Driver Gudang
070;;Irendy Alamsyah;Sales
071;;M Roji;HRGA
072;;Tarno;HRGA
073;;Daniel Prasetia;HRGA
074;;Widya Asmara;Sales
075;;Mukhtar Khodori;Sales
076;;Yoga Respaty;Sales
077;;Wahyu Eksanto;Sales
078;;Gilbert Iyong;Sales
079;;M Fahri Riziq;Marketing
080;;Pak Abdiel;HRGA
081;;Graziana Flora;FAT
082;;Fenti Wandari;FAT
083;;Achmad Syaihu;HRGA
084;;Surya Hazidin;Gudang
085;;Maria Dini P;HRGA
086;;Suhadi P;Sales
087;;Achmad Syaihu;GA Staff
088;;Deysi F;FAT
089;;Mikhael Obaja;Admin
090;;Bagus Maulana;Admin
091;;Roby Asit Effendi;Finance
092;;Jessy Theresia;HRGA
093;;Achmad Syaihu;GA Staff
094;;Anisa Al-Mas;Admin Support Staff
095;26 November 2026;Gilbert Iyong;Sales
096;01 Desember 2026;Fery Setyawan;NSM
097;03 Desember 2026;Laras Nanda Marjuningtyas;Distribution Logistic Staff
098;07 Desember 2026;Alvareza Hilka Pratama;HRGA Staff
099;07 Desember 2026;Kevin Pebie Ali;IT Staff
100;11 Desember 2026;Deysi F;FAT
101;23 Desember 2026;Yusuf Kurniawan;IT Staff
102;14 Desember 2026;Jeremy Khoe;Accounting Staff`,

  'perjanjian-kerja': `No;Tanggal;Nomor;Keterangan;Jabatan
1;;001/PK/HGA.PMPI/.10/2026;OL RSM;Sales & Marketing
2;12 Oktober 2026;002/PK/HGA.PMPI/12.10/2026;PB PHK MARIA DINI;HRGA SPV
3;13 Oktober 2026;003/PK/HGA.PMPI/13.10/2026;PB PHK SUHADI;Sales Makassar
4;14 Oktober 2026;004/PK/HGA.PMPI/14.10/2026;PB KOMPENSASI SUHADI;Sales Makassar
5;15 Oktober 2026;005/PK/HGA.PMPI/15.10/2026;PB PHK ACHMAD SYAIHU;GA Staff
6;15 Oktober 2026;006/PK/HGA.PMPI/15.10/2026;PB KOMPENSASI ACHMAD SYAIHU;GA Staff
7;27 Oktober 2026;007/PK/HGA.PMPI/27.10/2026;PB KOMPENSASI JESSY THERESIA;HRGA Staff
8;28 Oktober 2026;008/PK/HGA.PMPI/28.10/2026;PB PHK MIKHAEL OBAJA;Admin Staff
9;28 Oktober 2026;009/PK/HGA.PMPI/28.10/2026;PB KOMPENSASI MIKHAEL OBAJA;Admin Staff
10;09 November 2026;010/PK/HGA.PMPI/09.11/2026;PB KOMPENSASI BAGUS MAULANA;Admin Staff
11;02 November 2026;011/PK/HGA.PMPI/02.11/2026;PB PHK Alfred Jauli M;Sales & Marketing Manager
12;04 November 2026;012/PK/HGA.PMPI/04.11/2026;OL Fery Setiawan;NSM
13;04 November 2026;013/PK/HGA.PMPI/04.11/2026;PB PHK Roby Asit Effendi;Finance Staff
14;04 November 2026;014/PK/HGA.PMPI/04.11/2026;PB Kompensasi Roby Asit Effendi;Finance Staff
15;09 November 2026;015/PK/HGA.PMPI/09.11/2026;PB PHK BAGUS MAULANA;Admin Staff
16;12 November 2026;016/PK/HGA.PMPI/11.11/2026;PB PHK BAGUS MAULANA;Admin Staff
17;12 November 2026;017/PK/HGA.PMPI/11.11/2026;PB PHK BAGUS MAULANA;Admin Staff
18;12 November 2026;018/PK/HGA.PMPI/12.11/2026;OL Teddy;IT dan Macro Staff
19;13 November 2026;019/PK/HGA.PMPI/14.11/2026;PB Kompensasi Muharam;Sales
20;16 November 2026;020/PK/HGA.PMPI/16.11/2026;PB Kompensasi Gelmon Ferdinant M;Sales
21;16 November 2026;021/PK/HGA.PMPI/16.11/2026;OL Anisa-Al Mas;Admin Staff
22;16 November 2026;022/PK/HGA.PMPI/16.11/2026;PB PHK ACHMAD SYAIHU;GA Staff
23;16 November 2026;023/PK/HGA.PMPI/16.11/2026;PB KOMPENSASI ACHMAD SYAIHU;GA Staff
24;18 November 2026;024/PK/HGA.PMPI/18.11/2026;PB PHK Anisa Al-Mas;Admin Staff
25;18 November 2026;025/PK/HGA.PMPI/18.11/2026;NDA Anisa Al-Mas;Admin Staff
26;;026/PK/HGA.PMPI/18.11/2026;;
27;;027/PK/HGA.PMPI/18.11/2026;;
28;;028/PK/HGA.PMPI/18.11/2026;;
29;;029/PK/HGA.PMPI/18.11/2026;;
30;;030/PK/HGA.PMPI/18.11/2026;;
31;;031/PK/HGA.PMPI/18.11/2026;;
32;20 November 2026;032/PK/HGA.PMPI/20.11/2026;OL Friska Rasni;Accounting Staff
33;;033/PK/HGA.PMPI;;
34;;034/PK/HGA.PMPI;;
35;;035/PK/HGA.PMPI;;
36;;036/PK/HGA.PMPI;;
37;;037/PK/HGA.PMPI;;
38;25 November 2026;038/PK/HGA.PMPI/25.11/2026;OL Alvareza;HRGA Staff
39;25 November 2026;039/PK/HGA.PMPI/25.11/2026;OL Jeremy Khoe;Accounting Staff
40;26 November 2026;040/PK/HGA.PMPI/26.11/2026;PB PHK Gilbert Iyong;Sales Karawang
41;26 November 2026;041/PK/HGA.PMPI/26.11/2026;PB Kompensasi Gilbert Iyong;Sales Karawang
42;01 Desember 2026;042/PK/HGA.PMPI/01.12/2026;NDA NSM Fery Setyawan;NSM
43;01 Desember 2026;043/PK/HGA.PMPI/01.12/2026;NDA NSM Fery Setyawan;NSM
44;02 Desember 2026;044/PK/HGA.PMPI/02.12/2026;PB PHK SITI;Admin Gudang
45;02 Desember 2026;045/PK/HGA.PMPI/02.12/2026;PB PHK SHERLY;Admin Gudang
46;03 Desember 2026;046/PK/HGA.PMPI/03.12/2026;PB Kompensasi Laras Nanda;Admin Gudang
47;03 Desember 2026;047/PK/HGA.PMPI/03.12/2026;PB PHK Laras Nanda;Admin Gudang
48;03 Desember 2026;048/PK/HGA.PMPI/03.12/2026;OL Kevin Pebie Ali;IT Staff
49;03 Desember 2026;049/PK/HGA.PMPI/03.12/2026;PB Kompensasi Roby Asit;Accounting Staff
50;07 Desember 2026;050/PK/HGA.PMPI/07.12/2026;NDA Alvareza Hilka Pratama;HRGA Staff
51;07 Desember 2026;051/PK/HGA.PMPI/07.12/2026;PB PHK Alvareza Hilka Pratama;HRGA Staff
52;07 Desember 2026;052/PK/HGA.PMPI/07.12/2026;NDA Kevin Pebie Ali;IT Staff
53;07 Desember 2026;053/PK/HGA.PMPI/07.12/2026;PB PHK Kevin Pebie Ali;IT Staff
54;11 November 2026;054/PK/HGA.PMPI/11.11/2026;PB PHK Deysi;Accounting Staff
55;11 November 2026;055/PK/HGA.PMPI/11.11/2026;PB Kompensasi Deysi;Accounting Staff
56;10 Desember 2026;056/PK/HGA.PMPI/10.12/2026;PB PHK Deysi;Accounting Staff
57;10 Desember 2026;057/PK/HGA.PMPI/10.12/2026;PB Kompensasi Deysi;Accounting Staff
58;23 Desember 2026;058/PK/HGA.PMPI/23.12/2026;PB PHK Yusuf Kurniawan;IT Staff
59;23 Desember 2026;059/PK/HGA.PMPI/23.12/2026;PB Kompensasi Yusuf Kurniawan;IT Staff`,

  paklaring: `Nomor;Tanggal;Nama;Keterangan
001;31 Desember 2025;Sancu;
002;31 Desember 2025;Kimberly;
003;31 Desember 2025;Sunaryo;
004;31 Desember 2025;Maman D;
005;31 Desember 2025;Siswanto;
006;31 Desember 2025;Supri;
007;31 Januari 2026;Parman S;
008;14 Februari 2026;Rima Ratna;
009;28 Februari 2026;Sujana;
010;30 Maret 2026;Grace Amsalia;
011;30 Maret 2026;Yusuf Yulianto;
012;30 Maret 2026;Rezky R;
013;10 April 2026;Apriyanto C;
014;25 April 2026;Melinia Luky;
015;25 April 2026;M Ilyas F;
016;11 Mei 2026;Permana;
017;12 Mei 2026;Yeremi G Winata;
018;20 Mei 2026;Aldo Andrean;
019;;Satyo Anjas B;
020;21 April 2026;Eko Wahyudi;
021;30 April 2026;Ujang Suhendar;
022;25 Juni 2026;Fani Amanda Putri;
023;16 Juli 2026;Rinto Pranata B;
024;20 Juli 2026;Livia Desmonda Ria;
025;22 Juli 2026;Budi Setiawan;
026;30 April 2025;Linda Halim;
027;10 Agustus 2026;Tri Nufus F;
028;20 September 2026;Piki;
029;20 September 2026;Luki;
030;20 September 2026;Gunawan Syahputra;
031;20 September 2026;M Roji;
032;20 September 2026;Sandy Yudha;
033;30 September 2026;Ryan Firmansyah;
034;12 Oktober 2026;Brian Hin Hadiprojo;
035;12 Oktober 2026;Brian Hin Hadiprojo;
036;31 Oktober 2026;Alfred Jauli M;
037;31 Oktober 2026;Alfred Jauli M;
038;;;
039;;;
040;;;
041;;;
042;;;
043;;;
044;;;
045;;;
046;;;
047;;;
048;;;
049;;;
050;;;
051;;;
052;;;
053;;;
054;;;
055;;;
056;;;
057;;;
058;;;
059;;;
060;;;
061;;;
062;;;
063;;;
064;;;
065;09 Agustus 2026;Jessy Theresia;Surat Referensi Kerja
066;09 Agustus 2026;Jessy Theresia;Surat Keterangan Kerja
067;30 November 2026;Jessy Theresia;Surat Referensi Kerja
068;30 November 2026;Jessy Theresia;Surat Keterangan Kerja
069;01 Desember 2026;Muhammad Fahri Riziq;Surat Referensi Kerja
070;01 Desember 2026;Muhammad Fahri Riziq;Surat Keterangan Kerja
071;03 Desember 2026;Roby Asit Effendi;Surat Referensi Kerja
072;03 Desember 2026;Roby Asit Effendi;Surat Keterangan Kerja`,

  sk: `Tanggal;Nomor;Keterangan;Jabatan
10 Agustus 2026;059/SK/HGA.PMPI/10.08/2026;SK Kartap Jessy Theresia;HRGA Staff
02 November 2026;060/SK/HGA.PMPI/02.11/2026;SK Eddy Haryono;Driver Staff Gudang
18 November 2026;061/SK/HGA.PMPI/18.11/2026;SK Promosi Winda;Operation Manager`,

  sp: `No;Tanggal;Nama;Jabatan;SP;Keterangan
001;;Eko Wahyudi;Sales;SP1;
002;;Eko Wahyudi;Sales;SP2;
003;;Rima Ratna P;Sales;SP2;
004;;Rima Ratna P;Sales;SP3;
005;;Dito Zwitsallino;Sales;SP1;
006;;Yusuf Yulianto;Sales;SP1;
007;;Eko Wahyudi;Sales;SP3;
008;;Albertus Rangga;Sales;SP1;
009;;Dito Zwitsallino;Sales;SP2;
010;;Indra Maulana;Sales;SP1;
011;;Indra Maulana;Sales;SP3;
012;;Rachman Jamil;Sales;SP1;
013;;Rachman Jamil;Sales;SP2;
014;;Gilbert Iyong;Sales;SP1;
015;;Jessy Theresia;HRGA;SP1;Kelalaian tanggung jawab
016;;Sakiya;Sales Manager;SP1;Tidak Menjalankan Rute yang sudah diminta 1 tahun lalu
017;;Alfred;Sales Manager;SP1;Tidak Menjalankan Rute yang sudah diminta 1 tahun lalu
018;;Budi;Nasional Sales Manager;SP1;Tidak Menjalankan Rute yang sudah diminta 1 tahun lalu
019;;Budi;Nasional Sales Manager;SP2;Tidak Capai EC dan NOO
020;;;;;
021;;;;;
022;;;;;
023;;;Sales SPV;SP1;Tidak Capai EC
024;;;;;
025;;;;;
026;;;;;
027;;;;;
028;;;;;
029;;;;;
030;26 Oktober 2026;Chandra Liauw;Sales;SP1;
031;06 November 2026;Habibi;Sales;SP2;
032;03 November 2026;Jessy Theresia;HRGA;SP2;
033;18 November 2026;Jessy Theresia;HRGA;SP3;
034;26 November 2026;Chandra Liauw;Sales;SP2;
035;26 November 2026;Aldy;Sales SPV;SP2;
036;04 Desember 2026;Yenni Kurniawati Rusli;Finance Controller;SP1;`,

  st: `No;Tanggal;Keterangan;Jabatan
001;;Albertus Rangga;Sales
002;;Geraldy Johanes;Sales
003;;Abdul Hakim;Sales
004;;Supardiansyah;Sales
005;;Tri Nufus;Sales
006;;Indra Maulana;Sales
007;;Irendy Alamsyah;Sales
008;;M Fahri;Sales
009;;Rinto Pranata;Sales
010;;Arther Abneer;Sales SPV
011;;Irendhy Alamsyah;Sales`,

  umum: `Tanggal;Nomor;Keterangan;Jabatan
31 Oktober 2026;001/IN/HGA.PMPI/31.10/2026;Respon Surat Resign Alfred Jauli Marganda;Sales Manager
01 Desember 2026;002/IN/HGA.PMPI/01.12/2026;Internal Memo Ketentuan Absensi;`,
};

const SEED_BOOK_ORDER: readonly LetterBookId[] = [
  'pkwt',
  'perjanjian-kerja',
  'paklaring',
  'sk',
  'sp',
  'st',
  'umum',
];

let cachedDefaultRegisters: LetterNumberRegisterEntry[] | null = null;

export function loadDefaultCsvLetterNumberRegisters(): LetterNumberRegisterEntry[] {
  if (!cachedDefaultRegisters) {
    cachedDefaultRegisters = SEED_BOOK_ORDER.flatMap((bookId) =>
      parseOfficialBookCsvToRegisterEntries({
        bookId,
        rawCsv: DEFAULT_LETTER_NUMBER_REGISTER_CSVS[bookId],
        timestamp: CSV_REGISTER_SEED_TIMESTAMP,
      }),
    );
  }
  return structuredClone(cachedDefaultRegisters);
}
