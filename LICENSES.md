# 품새 거울의 시범 자료와 이용 조건

## 내장한 태극 1~8장 시범

QingWei Zheng (2025). [Taekwondo Poomsae (8 Forms) — Front & Side Videos with 12‑Keypoint Pose Annotations (MediaPipe)](https://data.mendeley.com/datasets/bjy7vr4xkt/1). Mendeley Data V1. [DOI 10.17632/bjy7vr4xkt.1](https://doi.org/10.17632/bjy7vr4xkt.1). [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

정면·측면 동영상과 프레임별 관절 자료가 함께 공개된 데이터 세트다. 용량과 초상 노출을 줄이기 위해 정면 동영상에 대응하는 12개 관절의 좌표·신뢰도만 배포한다. 원본 영상이나 얼굴은 포함하지 않는다. 전신 움직임은 브라우저에서 직접 그린다. 30 fps CSV를 15 fps로 줄여 결측값을 0으로 처리하고, 10,000을 곱해 반올림한 정수로 변환했다. 앱의 동작 안내에 맞게 구분점을 추가했다. 연구자가 채점 기준을 인증한 것은 아니다.

| 품새 | 원본 정면 영상과 CSV의 공통 파일명 | 변환 파일 |
| --- | --- | --- |
| 태극 1장 | 1st_Frontal | [t1.json](public/assets/poses/t1.json) |
| 태극 2장 | 2nd_Frontal | [t2.json](public/assets/poses/t2.json) |
| 태극 3장 | 3rd_Frontal | [t3.json](public/assets/poses/t3.json) |
| 태극 4장 | 4th_Frontal | [t4.json](public/assets/poses/t4.json) |
| 태극 5장 | 5th_Frontal | [t5.json](public/assets/poses/t5.json) |
| 태극 6장 | 6th_Frontal | [t6.json](public/assets/poses/t6.json) |
| 태극 7장 | 7th_Frontal | [t7.json](public/assets/poses/t7.json) |
| 태극 8장 | 8th_Frontal | [t8.json](public/assets/poses/t8.json) |

재사용 시 저자와 출처, 라이선스 링크, 변경 여부를 표시한다. 위 시범 자료에는 CC BY 4.0이 계속 적용된다. 파일 확인과 변환 방법은 [tools/verify.py](tools/verify.py)에 있다.

## 외부 시청과 참고 자료

- [국기원 공식 채널](https://www.youtube.com/@kukkiwonpr)의 한국어 시범 17편은 [품새별 시청 주소](public/videos.js)로 연결한다. 재배포 권한을 확인하지 못해 링크 또는 사용자가 직접 연 YouTube 개인정보 보호 강화 모드에서만 재생한다. 영상, 미리보기 이미지, 소리, 관절 좌표를 가져오지 않는다.
- 고려·금강·태백·평원·십진·지태·천권·한수·일여는 [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Poomsae), [Pexels](https://www.pexels.com/search/videos/taekwondo/), [Pixabay](https://pixabay.com/videos/search/taekwondo/) 등에서 품새별 전체 시범과 재배포 허용을 함께 확인하지 못했다. 비교에는 교사가 직접 촬영하고 사용을 허락한 파일을 기기에서 연다.
- 한국문화정보원(2019)의 태권도 품새 태극 1~8장 3D 자료는 [공공누리 제1유형](https://www.kogl.or.kr/recommend/recommendDivView.do?division=3D&recommendIdx=10414)이며 품새별 상세 페이지로만 연결한다.
- 동작 순서, 서기, 시선의 근거와 문헌 간 차이는 [태극 품새](SOURCES-TAEGEUK.md), [유단자 품새](SOURCES-DAN.md)에 정리했다.

## 자세 인식

[MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 및 [Pose Landmarker Lite](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) · Google. [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). 모델과 실행 파일은 앱과 같은 출처에서 불러온다.
