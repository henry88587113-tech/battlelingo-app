import ChoiceRound from "./ChoiceRound";

export default function ListeningMcq(props) {
  return (
    <ChoiceRound
      {...props}
      gameType="listening"
      count={Number(props.count) > 0 ? Number(props.count) : 6}
      roundTime={20}
      badge="LISTEN"
      promptLabel="듣기 · 무엇을 들었나요?"
      promptLabelEn="Listening · what did you hear?"
      speakMode
    />
  );
}