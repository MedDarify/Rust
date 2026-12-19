
import Closing from "@/components/Closing";
import Hero from "@/components/Hero";
import Roles from "@/components/Roles";
import SiteHeader from "@/components/SiteHeader";
import Structure from "@/components/Structure";
import TaskFlow from "@/components/TaskFlow";

export default function Home() {
    return (
        <>
            <SiteHeader />
            <main>
                <Hero />
                <Structure />
                <TaskFlow />
                <Roles />
            </main>
            <Closing />
        </>
    );
}