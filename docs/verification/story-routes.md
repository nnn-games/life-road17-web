# 시제품 결말 재현표

[이야기 지도](../features/stories/README.md) · [판정 규칙](../features/play/README.md)

2026-12-16 · HTML v13의 내장 데이터와 판정 함수를 이용한 오프라인 계산이다. 각 행은 새 기록, 미니게임 끔, 소포·인연 보너스 없음으로 시작한다. 두 돌발 사건은 배정 순서대로 고정한다. 멈춘 판에서는 배정한 사건을 만나기 전에 끝날 수도 있다. 선택 뒤 +는 확률 성공, −는 실패를 고정한 것이다. 마지막 값은 인물별 자원 순서다. 실제 브라우저 입력과 3D 구현은 미확인이다.

| 인물 | 결말 | 돌발 배정 | 선택 순서 | 마지막 값 |
|---|---|---|---|---|
| [01](../features/stories/01.md) | 버텨낸 길 | flu · leak | B+CCCCBAA+CB | 76 / 14 / 65 / 50 |
| [01](../features/stories/01.md) | 멈춘 길 | flu · leak | CCCBACAA− | 46 / 9 / 64 / 44 |
| [01](../features/stories/01.md) | 숨은 결말 | flu · call | ABABABACAC | 33 / 33 / 62 / 56 |
| [01](../features/stories/01.md) | 희망의 길 | snow · call | ABCACABA+AC | 58 / 31 / 31 / 79 |
| [02](../features/stories/02.md) | 버텨낸 길 | frost · hail | CBBBBCCB+AC | 63 / 49 / 48 / 34 |
| [02](../features/stories/02.md) | 멈춘 길 | drought · hail | ACCAAABB−B | 7 / 48 / 50 / 35 |
| [02](../features/stories/02.md) | 희망의 길 | drought · hail | BABBCABACA | 47 / 36 / 39 / 54 |
| [02](../features/stories/02.md) | 숨은 결말 | drought · hail | CACBABBACA | 35 / 48 / 43 / 52 |
| [03](../features/stories/03.md) | 버텨낸 길 | heat · sugar | BBBBBBAAC−A | 35 / 40 / 42 / 47 |
| [03](../features/stories/03.md) | 멈춘 길 | washout · night | BACCCACB−C− | 49 / 8 / 73 / 30 |
| [03](../features/stories/03.md) | 희망의 길 | washout · night | BBBBCAAAAA | 27 / 38 / 53 / 63 |
| [03](../features/stories/03.md) | 숨은 결말 | heat · night | CBABCCCB+BC | 34 / 35 / 64 / 68 |
| [04](../features/stories/04.md) | 버텨낸 길 | fog · grandma | CABBABCCCC | 25 / 22 / 73 / 60 |
| [04](../features/stories/04.md) | 멈춘 길 | fog · grandma | ABCBC−CAA− | 14 / 7 / 55 / 57 |
| [04](../features/stories/04.md) | 숨은 결말 | fog · festival | BBCBBCAA+BC | 34 / 29 / 65 / 54 |
| [04](../features/stories/04.md) | 희망의 길 | typhoon · festival | BCCBBCBCAC | 43 / 25 / 68 / 55 |
| [05](../features/stories/05.md) | 멈춘 길 | overtime · rain | BBABAAB+AC | 6 / 56 / 87 / 72 |
| [05](../features/stories/05.md) | 버텨낸 길 | fever · rain | CCCAABB−CBC | 17 / 61 / 38 / 49 |
| [05](../features/stories/05.md) | 숨은 결말 | overtime · mother | CBCCAACACB | 51 / 32 / 65 / 57 |
| [05](../features/stories/05.md) | 희망의 길 | overtime · mother | BBABACCABA | 48 / 45 / 64 / 79 |
| [06](../features/stories/06.md) | 멈춘 길 | storm · flood | A+BAABCCB+C | 70 / 62 / 59 / 10 |
| [06](../features/stories/06.md) | 버텨낸 길 | storm · flood | BCBCAAACCB | 56 / 38 / 62 / 28 |
| [06](../features/stories/06.md) | 희망의 길 | heat · flood | CBACACCB−BA | 31 / 49 / 53 / 61 |
| [06](../features/stories/06.md) | 숨은 결말 | heat · flood | CABCABAABA | 28 / 28 / 76 / 85 |
| [07](../features/stories/07.md) | 희망의 길 | calm · heatwave | CBBBCABAAB | 45 / 36 / 72 / 64 |
| [07](../features/stories/07.md) | 버텨낸 길 | calm · blackout | BBCBABC+CCA | 15 / 52 / 84 / 80 |
| [07](../features/stories/07.md) | 멈춘 길 | calm · heatwave | BBAAAAC+B− | 2 / 36 / 93 / 52 |
| [07](../features/stories/07.md) | 숨은 결말 | gale · blackout | A−CBCACC+ABC | 30 / 43 / 42 / 67 |
| [08](../features/stories/08.md) | 버텨낸 길 | frost · rush | CCBCCCACBC | 52 / 44 / 36 / 34 |
| [08](../features/stories/08.md) | 멈춘 길 | heat · rush | A−ABCAAC−B−C | 9 / 30 / 43 / 36 |
| [08](../features/stories/08.md) | 희망의 길 | frost · night | CBCABCBACA | 34 / 50 / 37 / 60 |
| [08](../features/stories/08.md) | 숨은 결말 | heat · night | A+ABAABC−ABA | 36 / 28 / 54 / 77 |
| [09](../features/stories/09.md) | 버텨낸 길 | frost · landslide | BBAACAA+CBC | 33 / 59 / 84 / 15 |
| [09](../features/stories/09.md) | 멈춘 길 | heat · landslide | CBCCAA | 10 / 59 / 71 / 64 |
| [09](../features/stories/09.md) | 숨은 결말 | frost · outage | CCCBACBCAC | 26 / 70 / 37 / 59 |
| [09](../features/stories/09.md) | 희망의 길 | heat · landslide | CACABAA−AAB | 40 / 40 / 58 / 60 |
| [10](../features/stories/10.md) | 버텨낸 길 | lift · desk | A−BBBCBBABB | 57 / 30 / 59 / 44 |
| [10](../features/stories/10.md) | 멈춘 길 | rain · bus | CBCAABCB− | 0 / 70 / 53 / 68 |
| [10](../features/stories/10.md) | 희망의 길 | lift · bus | CCBAACCACA | 31 / 45 / 64 / 61 |
| [10](../features/stories/10.md) | 숨은 결말 | lift · bus | BBCBABBCBA | 46 / 46 / 63 / 70 |
| [11](../features/stories/11.md) | 멈춘 길 | heatwave · quake | CACBACCB− | 10 / 59 / 54 / 58 |
| [11](../features/stories/11.md) | 버텨낸 길 | typhoon · smoke | A−CCBABB+B+CB | 29 / 73 / 50 / 40 |
| [11](../features/stories/11.md) | 희망의 길 | heatwave · quake | CAAABBB−AAB | 25 / 60 / 70 / 59 |
| [11](../features/stories/11.md) | 숨은 결말 | heatwave · smoke | BBCBABACBB | 53 / 44 / 64 / 68 |
| [12](../features/stories/12.md) | 희망의 길 | holiday · washer | CBAACCA+AAB | 28 / 69 / 72 / 60 |
| [12](../features/stories/12.md) | 멈춘 길 | holiday · washer | CACBABA+B−AA | 7 / 61 / 59 / 86 |
| [12](../features/stories/12.md) | 버텨낸 길 | holiday · washer | CABCAABCBB | 45 / 33 / 68 / 36 |
| [12](../features/stories/12.md) | 숨은 결말 | mold · washer | BCCBACA−CAA | 35 / 53 / 50 / 79 |
| [13](../features/stories/13.md) | 버텨낸 길 | cold · drought | A+ABACACABA | 19 / 49 / 88 / 40 |
| [13](../features/stories/13.md) | 숨은 결말 | cold · rain | CCCCAAA+CAB | 57 / 46 / 37 / 69 |
| [13](../features/stories/13.md) | 멈춘 길 | cold · rain | CBCCABA−B+C | 10 / 60 / 66 / 65 |
| [13](../features/stories/13.md) | 희망의 길 | warm · drought | CBCACCCABA | 25 / 56 / 52 / 75 |
| [14](../features/stories/14.md) | 희망의 길 | heat · oil | BAAACBBABA | 37 / 60 / 54 / 56 |
| [14](../features/stories/14.md) | 버텨낸 길 | heat · jelly | CBCBAAC+CAA | 20 / 53 / 81 / 80 |
| [14](../features/stories/14.md) | 멈춘 길 | heat · jelly | A−BAABBAAAC | 6 / 60 / 63 / 38 |
| [14](../features/stories/14.md) | 숨은 결말 | storm · jelly | BCCAAAC+CBA | 26 / 54 / 56 / 67 |
| [15](../features/stories/15.md) | 버텨낸 길 | frost · market | A+CACAAAB−AB | 49 / 26 / 68 / 44 |
| [15](../features/stories/15.md) | 숨은 결말 | drymay · market | CCBCAAC+ABC | 30 / 53 / 74 / 60 |
| [15](../features/stories/15.md) | 희망의 길 | frost · market | CAABABBAAB | 28 / 47 / 74 / 62 |
| [15](../features/stories/15.md) | 멈춘 길 | rain · market | CCCCCA | 86 / 58 / 56 / 8 |
| [16](../features/stories/16.md) | 버텨낸 길 | chat · hearing | BCCABBA−B−AB | 49 / 42 / 74 / 25 |
| [16](../features/stories/16.md) | 멈춘 길 | repost · hearing | CBBCCAA−B+BC | 8 / 59 / 65 / 42 |
| [16](../features/stories/16.md) | 숨은 결말 | chat · walk | CBACABA+B+BA | 36 / 41 / 62 / 84 |
| [16](../features/stories/16.md) | 희망의 길 | chat · walk | BBBACBCCAA | 26 / 55 / 80 / 60 |
| [17](../features/stories/17.md) | 멈춘 길 | rush · machine | A+BABBAB−B−AA | 3 / 63 / 72 / 31 |
| [17](../features/stories/17.md) | 버텨낸 길 | leak · machine | CCCBACACAC | 27 / 70 / 63 / 43 |
| [17](../features/stories/17.md) | 숨은 결말 | rush · machine | A−BCABBAB+BA | 30 / 38 / 59 / 72 |
| [17](../features/stories/17.md) | 희망의 길 | leak · machine | A−ACBBBCCAA | 40 / 43 / 48 / 56 |
