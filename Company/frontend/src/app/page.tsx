
import Closing from "@/components/Closing";
import Hero from "@/components/Hero";
import Inside from "@/components/Inside";
import Questions from "@/components/Questions";
import Roles from "@/components/Roles";
import SiteHeader from "@/components/SiteHeader";
import Structure from "@/components/Structure";

export default function Home() {
    return (
        <>
            <SiteHeader />
            <main>
                <Hero />
                <Structure />
                <Inside />
                <Roles />
                <Questions />
            </main>
            <Closing />
        </>
    );
}