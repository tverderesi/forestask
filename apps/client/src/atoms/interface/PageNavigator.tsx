import React, { useContext } from "react";
import { FaArrowLeft, FaArrowRight } from "react-icons/fa";
import { Steps } from "./Steps";
import { StepProps } from "../../types/Types";
import RegisterContext from "../../context/RegisterContext";
import useHandlePageChange from "../../hooks/useHandlePageChange";

type PageNavigatorProps = StepProps & {
  currentPage?: number;
  setCurrentPage?: React.Dispatch<React.SetStateAction<number>>;
};

export const PageNavigator: React.FC<PageNavigatorProps> = ({
  steps = false,
  totalPages = typeof steps !== "boolean" && steps.length,
  currentPage: controlledPage,
  setCurrentPage,
}) => {
  const { currentPage: registrationPage, dispatch } = useContext(RegisterContext);
  const currentPage = controlledPage ?? registrationPage;

  const handleBack = useHandlePageChange("-", dispatch);
  const handleNext = useHandlePageChange("+", dispatch);

  const buttonClasses = `btn btn-ghost bg-fandango-400 hover:bg-fandango-400 hover:lavender-web-50  active:bg-fandango-400 active:lavender-web-50 rounded-lg text-lavender-web-50 mt-3 btn-square btn-sm  capitalize text-base font-semibold ${
    steps && "mt-1"
  } `;

  return (
    <div
      className={`flex justify-between items-start h-[10%] self-center font-semibold w-full`}
    >
      <button
        className={buttonClasses}
        disabled={currentPage === 1}
        onClick={setCurrentPage ? () => setCurrentPage((page) => page - 1) : handleBack}
      >
        <FaArrowLeft />
      </button>
      <Steps steps={steps} />
      <button
        className={buttonClasses}
        disabled={currentPage === totalPages}
        onClick={setCurrentPage ? () => setCurrentPage((page) => page + 1) : handleNext}
      >
        <FaArrowRight />
      </button>
    </div>
  );
};
