// Only these runtime resources belong in the student-facing static site.
export const publicFiles=new Set([
  'index.html', 'teacher-footer.js','privacy.html','site.webmanifest','style.css','og.png','apple-touch-icon.png',
  'icon-192.png','icon-512.png','favicon.svg','favicon.ico','dobok.svg','taegeuk.svg',
  'viewer.js','analysis.js','app.js','dan.js','icons.js','practice.js','report.js','settings.js',
  'skeleton.js','taegeuk.js','teacher-file.js','timeline.js','videos.js','assets/pose_landmarker_lite.task',
  'assets/Apache-2.0.txt',...Array.from({length:8},(_,i)=>'assets/poses/t'+(i+1)+'.json')
])
