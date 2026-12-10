import { Component } from "react";

// 중계 보드 안쪽에서 예외가 나도 화면 전체가 빈 채로 남지 않게 받아내는 경계.
export default class BroadcastBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prevProps) {
    if (this.state.failed && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="flex h-[1080px] w-[1920px] items-center justify-center bg-[#060b1e]">
          <div className="rounded-3xl border border-cyan-400/25 bg-white/[0.03] px-12 py-10 text-center">
            <p className="font-display text-[26px] font-bold text-cyan-200">중계 화면을 다시 연결하는 중</p>
            <p className="mt-3 text-[17px] text-slate-400">새로고침 버튼을 누르면 최신 경기로 돌아갑니다.</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}