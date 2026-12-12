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

### 기준 자세를 보류한 여섯 동작

[대조 검사](tools/camera_scenarios.py)는 배포 자료와 같은 원본의 정면·측면 CSV를 각각 15 fps로 읽는다. 누락된 행에는 신뢰도 0을 넣어 뒤 프레임의 번호를 유지했다. 아래 번호는 각 자료에서 0부터 센 값이며 두 영상이 정확히 동기화됐다고 가정하지 않는다.

| 동작 | 정면과 측면 자료를 대조한 결과 |
| --- | --- |
| 태극 4장 2번 | 정면 57~67번에서 12개 관절이 모두 빠졌다. 그 전에는 손목이 화면을 벗어나고 뒤에는 방향이 바뀐다. 측면 58~67번의 오른쪽 발목은 화면 높이의 99.45% 아래에 걸친다. |
| 태극 5장 2번 | 정면 47~48번 사이 왼쪽 손목이 화면 너비의 20.4%만큼 이동한다. 사이에 있는 원본 95번(30 fps)에서도 이미 손목이 넘어갔다. 측면 46~47번도 손목 높이가 화면 높이의 20.4%만큼 바뀌어 내려치기를 끝낸 순간을 구분하기 어렵다. |
| 태극 5장 10~12번 | 정면 196~225번은 모든 관절이 비고 226~249번은 두 발목 모두 신뢰도가 0.5 미만이다. 측면 221~224번의 오른쪽 손목은 화면 밖이고 원본 460~497번(30 fps)은 38개 행이 연속으로 빠졌다. 세 동작의 방향 전환과 팔굽 위치를 직선으로 이을 수 없다. |
| 태극 8장 8번 | 정면 251~325번의 양 무릎과 발목 좌표·신뢰도가 5초간 고정되고 293~325번은 골반도 움직이지 않는다. 측면 280~325번은 오른쪽 발목이 화면 하단에 붙어 있어 앞굽이를 확인하기 어렵다. |

측면에서 본 가로 위치는 정면 영상의 깊이에 해당한다. 2차원 측면 좌표만으로 정면 가로 위치를 복원할 수 없어 두 자료를 섞지 않았다. 앞뒤 프레임을 이용한 보간은 재생 구간에만 적용한다. 위 여섯 동작은 교사 시범으로 기준을 보충할 수 있다.

검사는 `python verify.py --audit-poses --sample .work/taegeuk.zip`으로 재현할 수 있다. 가짜 카메라 테스트도 같은 자료의 태극 1장 정면 영상만 쓴다. 원본을 축소한 영상, 상체를 잘라낸 영상, 5초마다 0.6초씩 화면을 가린 영상을 임시로 생성한다. 테스트 영상과 화면 캡처는 배포하지 않는다.

## 외부 시청과 참고 자료

- [국기원 공식 채널](https://www.youtube.com/@kukkiwonpr)의 한국어 시범 17편은 [품새별 시청 주소](public/videos.js)로 연결한다. 재배포 권한을 확인하지 못해 링크 또는 사용자가 직접 연 YouTube 개인정보 보호 강화 모드에서만 재생한다. 영상, 미리보기 이미지, 소리, 관절 좌표를 가져오지 않는다.
- 고려·금강·태백·평원·십진·지태·천권·한수·일여는 [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:Poomsae), [Pexels](https://www.pexels.com/search/videos/taekwondo/), [Pixabay](https://pixabay.com/videos/search/taekwondo/) 등에서 품새별 전체 시범과 재배포 허용을 함께 확인하지 못했다. 비교에는 교사가 직접 촬영하고 사용을 허락한 파일을 기기에서 연다.
- 한국문화정보원(2019)의 태권도 품새 태극 1~8장 3D 자료는 [공공누리 제1유형](https://www.kogl.or.kr/recommend/recommendDivView.do?division=3D&recommendIdx=10414)이며 품새별 상세 페이지로만 연결한다.
- 동작 순서, 서기, 시선의 근거와 문헌 간 차이는 [태극 품새](SOURCES-TAEGEUK.md), [유단자 품새](SOURCES-DAN.md)에 정리했다.

## 자세 인식

[MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) 및 [Pose Landmarker Lite](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) · Google. [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). 모델과 실행 파일은 앱과 같은 출처에서 불러온다.
