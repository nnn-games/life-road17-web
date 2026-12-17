import './styles.css';
import { startGame } from './app/start.ts';

const root = document.getElementById('app');
if (!root) throw new Error('LifeRoad17: #app 요소를 찾을 수 없습니다.');

const game = startGame(root);

// 개발 서버에서 코드를 고치면 이전 앱의 루프·GPU 자원·소리를 해제한 뒤 새로 시작한다.
if (import.meta.hot) {
  import.meta.hot.accept();
  import.meta.hot.dispose(() => game.dispose());
}
