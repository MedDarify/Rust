import { Accordion, AccordionItem } from "@/components/ui/accordion";

const QUESTIONS = [
  {
    title: "What do I need to get started?",
    text: "A company name, one building with its first department, and a username and password for you. You become the company admin and can add everything else later.",
  },
  {
    title: "Can one person have more than one role?",
    text: "Yes. Their permissions add up. You can also give someone a single extra permission without changing their role.",
  },
  {
    title: "Who can see salaries?",
    text: "Everyone sees their own. Other people's salaries are only sent to those who may manage them, such as the finance manager.",
  },
  {
    title: "Who answers a time off request?",
    text: "Team leads answer for their own department. HR managers and company admins answer for the whole company. Nobody can approve their own.",
  },
  {
    title: "What happens when someone leaves?",
    text: "Deactivate their account. They can't sign in anymore, and the tasks they worked on stay in your history.",
  },
  {
    title: "Can I take my data out?",
    text: "Yes. People, tasks, the activity log and every chart download as a CSV file that opens in any spreadsheet.",
  },
];

export default function Questions() {
  return (
    <section id="questions" className="scroll-mt-20">
      <div className="mx-auto grid max-w-[88rem] gap-10 px-6 py-20 sm:px-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <h2 className="font-display text-5xl leading-[1.02] font-medium tracking-tight text-balance sm:text-7xl lg:sticky lg:top-28 lg:self-start">
          Questions people ask first
        </h2>
        <Accordion defaultValue={[0]}>
          {QUESTIONS.map(({ title, text }, index) => (
            <AccordionItem key={title} value={index} title={title}>
              {text}
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}
