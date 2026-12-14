import ChoiceRound from "./ChoiceRound";

export default function FillBlank(props) {
  return (
    <ChoiceRound
      {...props}
      gameType="fill-blank"
      count={Number(props.count) > 0 ? Number(props.count) : 6}
      roundTime={15}
      badge="BLANK"
      promptLabel="빈칸 채우기 · Fill in the blank"
      promptLabelEn="Fill in the blank"
    />
  );
}