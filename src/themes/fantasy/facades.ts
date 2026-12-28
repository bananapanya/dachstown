// 한 칸이 한 도트. 마지막 줄이 기단, .은 투명한 칸이다.
// 1~5 지붕, #-=+* 목재, a~e 석재, o 등창, rR! 불씨와 붉은 천, gG 채소, B 군기, vV 자수정.
const rows = (s: string) => s.trim().split("\n");

// 검은 석재와 놋쇠 장식, 자수정 등창을 함께 쓰는 마왕령의 건물들.
export const imperial = {
  // 상층 회랑과 꺾인 지붕을 가진 귀족 관저.
  manor: rows(`
.....+............+
.....3.....+......3
....431...3431...431
...43321.433321.43321
..54333254333325433321
..11+111111+111111+111
...dcdcdeeecdeeeccdcb
...cvoacvoacvoacvocba
...cvaacvaacvaacvacba
..dccccccccccccccccccb
.54+3433343334333433321
544333333332222222222221
11111+1111111111+11111111
..cdrrdccdeedcdrrdccbba
..cdrRdcdaaabcdRrdccaba
..cdrRdca##aacdRrdccoba
..cdardca##aacdradccaba
..cccccca##aaccccccbba
..abbbaaacccaaaaabbba
........cdddc`),
  // 건물 사이에 안마당이 난 층집.
  tenement: rows(`
..............e
...dc.........c
..dec.....d..432
..dcb.55444343321
..4433333333332221
.544333333322222221
.1111+11111+11111111
..cdooecdooccdaabca
..cdabdcdaaccdoobca
..deeeddeeedccbcbba
..cbbbccccbbbccbaa
..dabacdoocc4433321
..doobcdabcc33322221
..dcbccddddc11111111
..cbbaccbbacdvoacba
..da##cd##acdaaacba
..ca##cd##accccccba
..aabbbaabbbaaabbaa`),
  // 회랑 안쪽의 직물상. 끝이 올라간 차양 아래 상품이 걸린다.
  bazaar: rows(`
...d..............d
...c..+========+..c
..543333333333332221
.54333334333433332221
.111++111+++111++1111
..dcovaccoovacovaccba
+dcabbaccabbacabaccb+
.4rRrrddrrRrrddrrRr4
..4rrddrrrRrrrddrr4
..111++111+111++111
..dc#rr#vv#**#RR#dc
..dc#rR#vV#++#rr#dc
..dc#=+#==#==#=+#dc
..dc=============dc
..abbbbaaaabbbbabba`),
  // 별자리를 기록하는 천문탑. 두 기울어진 고리가 천구를 받친다.
  orrery: rows(`
..........+
.......+++++++
......+..=..*.+
.....+...=.*...+
....+...=**.=...+
....+..*vVVv.=..+
...=+=*=vVVv==+=+=
....+*..=vv.=...+
....*+...=..=..+
...*..+..=.=..+
.......+++++++
........acccb
.......cccddcb
....+ddddeeddcc+
....abbbccccbbba
.....dcavdavcba
.....dcavdavcba
.....dcacdaccca
....dccccccccccb
...43333333332221
..11+1111111111111
....dovcadabvodca
....dabcaaaabbdca
....ccca###acccca
...abbba###abbbbaa`),
  // 군수창의 철제 덧문과 방패.
  arsenal: rows(`
...dc..................dc
...cc..................cc
..dccd+=============+dcccb
..cc4443333333333333332ccba
.dcc4333333333333322222cccba
.cc1111111111+1111111111ccba
.ccdddcccdddrrrdddcccdddccba
.ccdrrcddabdr*rdbaddcrrdccba
.ccdrRcdabbdr*rdbbadcRrdccba
.ccdrrcaaabcdrcbaaaccrrdccba
.cccdcc=+=+=+c+=+=+=ccdccba
.cccccc=+=+=+c+=+=+=cccccba
.ccdddca=a=aaca=a=acccddcba
.abbbbbaaaaaabaaaaaabbbbbaa`),
  // 회전축에서 옆으로 뻗은 격자 들보. 끝의 짐은 별도로 들어 올린다.
  hoist: rows(`
......d
.....dcba
....dcacba
...dcaaacba
..dccaaaacba
.ddddddddddddddddddddd
.acaacbcbaacbacbacbacb
.aaacbbcabacacacacacaa
.ccccccccccccccccccccc
....cbbacb..ca
....cbaacb.ca
....cbaacbca
...ccbaacba
..dccbaacb
.dcaccbacb
.dcaccbacb
..cccbaacb
...ccbaacba
..dccbaacccb
.abbbbbbbbbba`),
  // 화산 자락의 제련로. 용암을 따라 세운 두 굴뚝은 높이가 다르다.
  smelter: rows(`
.....cbbba
.....abbba
......bba
......bba......bbba
.....cbbba.....abba
.....bbaba.....bba
.....bbbba....cbbba
....cbbbbaa...bbbba
....aaaaaaa...bbaba
...cbbbbbbba..bbbba
...bbbaabbba.acbbbaa
..cbbabraabbaaaaaaaa
..bbaaRRraabacbbbbba
.cbbarrRrraabbbaabbba
.bbaRrR!RRrabbarRaaba
.bbrrrrrrrrabbRR!raba
.ccccccccccccbbbbbbba
.aaaaaaaaaaaaaabbbba`),
};

export const facades = {
  well: rows(`
......5555
....54333321
..54433332221
.5433333222221
111111111111111
..=....-...-=
..=...=+=..-=
.cdddddddddcbb
.debaaabaabdcc
.cdeeeddddcbbb
.bccdcdccdbbba
..bbbbbbbbbaa`),
  // 숲 비탈을 파고든 풀지붕과 둥근 문.
  burrow: rows(`
..............cb
.......55555..bb
....5544444433322
...544344333333222
..54333333322333221
.4333332211222233221
43322211++++112222221
2111=+++-##-++==11112
..-=+oo-####-oo++=-
..-=+oo-##+=-oo+=-
...-=++-####-+=--
....---abbbba--`),
  // 한쪽은 앞으로 내밀고 다른 쪽은 한 층 낮춘 목조 연립주택.
  rowhouse: rows(`
.......5
......54321
.....54+3221...cc
....54=-+3221..bc
...54+e-e+3221.bc
..54+=oo=e+32215
.54+eeooee=+32543221
54+++++++++++4+432221
.+=-edd-dde-+ee+432221
.+d=+oo-oo+e=ooe+433221
.+de+oo-oo+e=ooee+433321
.++=+++++++==+++++=11111
..+=-=---==-+doode+=+=-
..bddd-##-=d+doode+=oo-
..bood-##-=d+++++++=oo-
..bood-##-=d-==--=+==-
..bdcd-##-=d-##-oo+=-
..bccb-##-cb-##-oo+=-
..abbbccccab-##-==--
............cccc`),
  smithy: rows(`
...bcccca
...addcba
....ccbba
....cdbaa
....ccbaa
...addcba
...bcdcb1..555555555555
..bccdcba.54444444444332
..bccdcba5333333333322221
..bccdcb544343343343222221
.bddcccb3333333333322222221
.bccdcbb11111111111111111111
.bcbabbba-=+++++++++++++=-
.bcaaaaba-=--=-------=--=-
.baaraaaab-..-=.....=-..=-
.baRrRaaab-...-.....-...=-
.baR!RRaab-.............=-
.bcccccccb-..bccccca....=-.===
.acccbccba-...baaaa.....=-=+==-
.abbbbbbaa-....bb.......=-====-
..............abba........----`),
  barn: rows(`
......5555555555555
....5433333333333332
...543333333333332221
..54-+---+333333322221
..4-+++=+-+44444432221
.54-=ooo=+-333333322221
.4-+=ooo=+-333333322221
54-++===++-4444444322221
411111111111111111111111
.-=+======+=-=++=++=+=-
.-+--------+-=--=--=+=-
.-+-*+==+*-+-=oo=oo=+=-
.-+--*++*--+-=oo=oo=+=-
.-+---**---+-=======+=-
.-+--*++*--+-==+=+=+=-
.-+-*+==+*-+-=+=+=+=-
.abbbbbbbbbbaaaaaaaa`),
  mill: rows(`
......5
.....5432
....543322
...54333221
..5443332221
.543333322221
.111111111111
...cdeeddba
...cdeedcba
...cdeedcba
...cdeedcba
..bdeooddcba
..bdeooddcba
..bddccddcba
.-+-+--+--+--
.+++++++++++=
..=ddccddcb=
.bddc--cdcbb
.bdd-##-dcbb
.bdd-##-dcbb
.bcc-##-ccbb
.abbaaaabbba`),
  // 부속채와 돌출 간판이 달린 여관.
  inn: rows(`
.............cc
......5......bc
.....54321...bc
.....4+322111bc
....54-433333321
....4+-+333333321
...54=-=4334433321
...4+oo+-3333333321
..54+oo+=43333332221
..4+-+-+--44444432221
.54+-+++-=333333322221
.411111111111111111111
..-dd-eddd-==--=--=+-
..-oo-eoo+-+=oo=oo=+----
..-oo-eoo+-+=oo=oo=+-.-.
..=+++++++=-========-.rrr
..-=-ddd-=-=555555555.r*r
..-+--c--+-43333333221rrr
..-+-###-+111111111111
..-+-###-+-=oo=oo=+=-
..-+-###-+-=oo=oo=+=-
..acbaaaacbbbcccbbbba
....cddddc`),
  // 계단 박공, 2층 아래로 아케이드가 이어진다.
  guild: rows(`
.....ee
.....dc
...eeddec
...ddoodb
..eddooddc
..dccccccb333321
.eddoodoodc333321
.dcdoodocdb4443321
edddcccccddc3333321
cccccccccccb1111111
.bedooedodb--==-+-
.bedooedodb-oo-=+-
.becccccddbcbbccb-
.bccccccccbaaaaab-
.bdbaaadbbbaabaab-
.bda###aadb-aa-ab-
.bda###aadb-aa-ab-
.cda###acdb-aa-ab-
.cda###acdb-aa-ab-
.abbaaaabbbbaaaab`),
  // 길에 면한 두 칸의 가게와 과일 진열대.
  arcade: rows(`
..............d
.............ede
...5555555555555555
..544444444444444332
.54333333333333332221
5444444444444444322221
11111111111111111111111
..+=--ooo-+--ooo--=+-
..+=--ooo-+--ooo--=+-
..rrrddrrrddrrrddrrr-
.rRRdeeRRdeeRRdeeRRr-
rRRdeeRRdeeRRdeeRRrr-
rrrddrrrddrrrddrrr=+-
.+-##-###+-##-###-=+-
.+-gGGrr#+-**+gGg-=+-
.+GggRrRr++*+GgGg+-+-
.+++++++++++++++++++-
.==+=++=+==+=++=+===-
.-------------------`),
  cart: rows(`
....cddddddc
...deeeddcccb
..deecddcbbbbc
..decaaacbbbbb
..dca###abcccb
..dca###abcccb
..+=+===+++++=
..-=-=++=====-===
.---=------=--...===
...-+-.aa-+-a
....-.....-`),
  barracks: rows(`
.....d...................d
.....-BBBBB..............-BBBB
.....-BBB................-BB
.....-...................-
.....55555555555555555555555
....5433333333333333333333332
...543333333333333333333333221
..54444444444555555444444442221
.5433333333344+--+44333333222221
5433333333344+BBBB+44333332222221
1111111111111+B**B+11111111111111
..dcccdcccdcc+B**B+ccdcccdccbcba
..cBBBedddooc++BB++coodddBBBcbaa
..dB*Bcoodoocd++++dcoodoob*Bcbaa
..dB*Bcoodoocbaaaabcoodoob*Bcbaa
..dcBcdccccca######acccccdBdcbaa
..dcccccdccca######acccccdddcba
..cccccccccca######accccccccbb
..bbbbbbbbbbaccccccaabbbbbbbb`),
  rack: rows(`
..c..d..c
.cdcceccec
..b..b..b
..=..=..=
-+++++++++-
.-=--=--=-
.-=..=..=-
.-=..=..=-
--=..=..=--`),
  target: rows(`
..+++.
.+ddc+-
+drRrd-
+dR!Rd-
+drRrd-
.+ddc+-
..+=+-
..=.=-
.=..=-
.=...=`),
  ...imperial,
};

export type Facade = keyof typeof facades;
